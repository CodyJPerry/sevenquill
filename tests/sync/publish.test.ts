import { afterAll, beforeAll, expect, test } from 'vitest';
import { buildPage } from '../../src/shared/build-page';
import { LIMITS } from '../../src/shared/limits';
import { CLOSE_CODES } from '../../src/shared/messages';
import { pause, RawSocket, TestServer, until } from './helpers';

const server = new TestServer(8811);
const shortLived = new TestServer(8821, { PAGE_LIFETIME_MS: 3_000 });
beforeAll(() => Promise.all([server.start(), shortLived.start()]), 60_000);
afterAll(() => Promise.all([server.remove(), shortLived.remove()]));

const setTitle = (value: string) => ({ type: 'set', section: 'header', field: 'title', value }) as const;

async function openAs(on: TestServer, pageId: string, name: string, agent = false) {
  const socket = new RawSocket(on.socketAddress(pageId));
  await socket.send({ kind: 'hello', since: 0, token: null });
  await socket.next('ready');
  await socket.send({ kind: 'join', name, ...(agent && { agent }) });
  await socket.next('joined');
  // Leaves only what happens from here on.
  socket.received.length = 0;
  return socket;
}

async function write(socket: RawSocket, title: string) {
  await socket.send({ kind: 'change', ref: crypto.randomUUID(), draft: setTitle(title) });
  return (await socket.next('changes')).changes[0]!;
}

test('the public page shows exactly what was listed, and changes only when someone publishes', async () => {
  const pageId = await server.createPage();
  const ana = await openAs(server, pageId, 'Ana');
  const ben = await openAs(server, pageId, 'Ben');
  const first = await write(ana, 'Secret-free title');
  const second = await write(ana, 'A draft nobody should see');
  await ana.send({ kind: 'publish', seqs: [first.seq] });
  const { published } = await ana.next('published');
  expect(published.publicId).not.toBe(pageId);
  expect((await ben.next('published')).published).toEqual(published);

  const live = (await server.livePage(published.publicId))!;
  expect(live.sections.map(({ kind, fields }) => ({ kind, fields }))).toEqual(
    buildPage([first]).order.map(id => ({ kind: buildPage([first]).sections[id]!.kind, fields: buildPage([first]).sections[id]!.fields })),
  );
  const everything = JSON.stringify(live);
  for (const secret of [pageId, first.author, first.ref, second.ref, 'draft', 'Ana', 'Ben']) expect(everything).not.toContain(secret);

  await write(ben, 'Later work');
  expect(await server.livePage(published.publicId)).toEqual(live);
  await pause(LIMITS.publishGapMs);
  await ben.send({ kind: 'publish', seqs: [first.seq, second.seq] });
  expect((await ben.next('published')).published.publicId).toBe(published.publicId);
  expect((await server.livePage(published.publicId))!.sections[0]!.fields.title).toBe('A draft nobody should see');
}, 20_000);

test('publishing is refused for agents, strangers, made-up lists and repeats', async () => {
  const pageId = await server.createPage();
  const ana = await openAs(server, pageId, 'Ana');
  const agent = await openAs(server, pageId, 'Claude', true);
  const { seq } = await write(ana, 'Hello');
  const reasonFor = async (socket: RawSocket, seqs: unknown) => {
    await socket.send({ kind: 'publish', seqs });
    return (await socket.next('publish-refused')).reason;
  };
  expect(await reasonFor(agent, [seq])).toContain('can’t publish');
  const stranger = new RawSocket(server.socketAddress(pageId));
  await stranger.send({ kind: 'hello', since: 0, token: null });
  await stranger.next('ready');
  expect(await reasonFor(stranger, [seq])).toContain('Pick a name');
  for (const list of [[99], 'all', [seq, 'x'], null]) expect(await reasonFor(ana, list)).toContain('doesn’t match');
  await ana.send({ kind: 'publish', seqs: [seq] });
  await ana.next('published');
  expect(await reasonFor(ana, [seq])).toContain('moment ago');
  expect(await server.livePage('A'.repeat(22))).toBeNull();
});

test('the recorded people never touch a line the visitor changed or has open, and stop when someone joins', async () => {
  const pageId = await server.createPage(true);
  const me = await openAs(server, pageId, 'Me');
  const mine = await write(me, 'My own title');
  await me.send({ kind: 'writing', line: { section: 'stalls', field: 'stall2About' } });
  me.received.length = 0;
  await me.send({ kind: 'play' });
  await pause(LIMITS.recordingGapMs + 200);
  expect(me.received.filter(message => message.kind === 'changes'), 'the open line is left alone').toEqual([]);
  await me.send({ kind: 'writing', line: null });
  me.received.length = 0;

  const played = [];
  for (let i = 0; i < 3; i++) {
    await me.send({ kind: 'play' });
    played.push((await me.next('changes')).changes[0]!);
    await pause(LIMITS.recordingGapMs + 100);
  }
  expect(played.every(change => change.author !== mine.author)).toBe(true);
  expect(played.some(change => change.type === 'set' && change.field === 'title' && change.section === 'header')).toBe(false);

  await openAs(server, pageId, 'Friend');
  me.received.length = 0;
  await me.send({ kind: 'play' });
  expect((await me.next('recording')).next).toBeNull();
  expect(me.received.some(message => message.kind === 'changes')).toBe(false);
}, 20_000);

test('an unused page is deleted along with its public page, but a change keeps it', async () => {
  const pageId = await shortLived.createPage();
  const ana = await openAs(shortLived, pageId, 'Ana');
  await pause(1_500);
  const { seq } = await write(ana, 'Still here');
  await ana.send({ kind: 'publish', seqs: [seq] });
  const { publicId } = (await ana.next('published')).published;
  await pause(2_000);
  expect(ana.closeCode, 'past the first date, but changed since').toBeNull();
  await until('the page to expire', () => ana.closeCode !== null, 8_000);
  expect(ana.closeCode).toBe(CLOSE_CODES.pageMissing);
  expect(await shortLived.livePage(publicId)).toBeNull();
  const back = new RawSocket(shortLived.socketAddress(pageId));
  await back.send({ kind: 'hello', since: 0, token: null });
  await until('the connection to close', () => back.closeCode !== null);
  expect(back.closeCode).toBe(CLOSE_CODES.pageMissing);
}, 20_000);
