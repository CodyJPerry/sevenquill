import { afterAll, beforeAll, expect, test } from 'vitest';
import { lineLength, LIMITS } from '../../src/shared/limits';
import { CLOSE_CODES } from '../../src/shared/messages';
import { pause, RawSocket, TestServer, until } from './helpers';

// Runs with the real limits.
const server = new TestServer(8801);
beforeAll(() => server.start(), 60_000);
afterAll(() => server.remove());

const setTitle = (value: string) => ({ type: 'set', section: 'header', field: 'title', value }) as const;
const change = (draft: unknown, ref: string = crypto.randomUUID()) => ({ kind: 'change', ref, draft });

async function open(pageId: string, token: string | null = null) {
  const socket = new RawSocket(server.socketAddress(pageId));
  await socket.send({ kind: 'hello', since: 0, token });
  const { you, authors } = await socket.next('welcome');
  return { socket, you, authors };
}

async function openAs(pageId: string, name: string) {
  const { socket } = await open(pageId);
  await socket.next('ready');
  await socket.send({ kind: 'join', name });
  return { socket, ...(await socket.next('joined')) };
}

test('the server decides the author, whatever the message claims', async () => {
  const pageId = await server.createPage();
  const ana = await openAs(pageId, 'Ana');
  const eve = await openAs(pageId, 'Eve');
  const claim = { author: ana.you.id, seq: 99, at: 1 };
  await eve.socket.send({ ...change({ ...setTitle('Not Ana'), ...claim }), ...claim });
  const [stored] = (await ana.socket.next('changes')).changes;
  expect(stored).toMatchObject({ author: eve.you.id, seq: 1, value: 'Not Ana' });
  expect(stored!.at).toBeGreaterThan(1);
});

test('a token brings back the same author, and is never shown to anyone else', async () => {
  const pageId = await server.createPage();
  const ana = await openAs(pageId, 'Ana');
  const back = await open(pageId, ana.token);
  expect(back.you).toEqual(ana.you);
  const stranger = await open(pageId, ana.you.id);
  expect(stranger.you).toBeNull();
  expect(JSON.stringify(stranger.authors)).not.toContain(ana.token);
});

test('someone who has not joined can read but not edit', async () => {
  const { socket } = await open(await server.createPage());
  await socket.next('ready');
  await socket.send(change(setTitle('Nope')));
  expect((await socket.next('refused')).retryAfterMs).toBeUndefined();
});

test('the same change sent twice is stored once', async () => {
  const pageId = await server.createPage();
  const ana = await openAs(pageId, 'Ana');
  const ben = await openAs(pageId, 'Ben');
  const message = change(setTitle('Once'));
  await ana.socket.send(message);
  await ana.socket.send(message);
  expect(await ana.socket.next('changes')).toEqual(await ana.socket.next('changes'));
  await pause(200);
  expect(ben.socket.received.filter(received => received.kind === 'changes')).toHaveLength(1);
});

test('an invalid change is refused with a reason', async () => {
  const ana = await openAs(await server.createPage(), 'Ana');
  await ana.socket.send(change(setTitle('x'.repeat(lineLength('header', 'title') + 1))));
  expect((await ana.socket.next('refused')).reason).toContain('40');
});

test('past the rate limit, a change is asked to wait rather than lost', async () => {
  const ana = await openAs(await server.createPage(), 'Ana');
  for (let i = 0; i < LIMITS.changesPerMinute; i++) await ana.socket.send(change(setTitle(`Title ${i}`)));
  await ana.socket.send(change(setTitle('One too many')));
  const refused = await ana.socket.next('refused');
  expect(refused.retryAfterMs).toBeGreaterThan(0);
  expect(refused.retryAfterMs).toBeLessThanOrEqual(60_000);
});

test('a guessed link opens nothing', async () => {
  const socket = new RawSocket(server.socketAddress('A'.repeat(22)));
  await socket.send({ kind: 'hello', since: 0, token: null });
  await until('the connection to close', () => socket.closeCode !== null);
  expect(socket.closeCode).toBe(CLOSE_CODES.pageMissing);
});

test('unreadable messages close the connection without harming the page', async () => {
  const pageId = await server.createPage();
  const { socket } = await open(pageId);
  await socket.send('not json');
  await until('the connection to close', () => socket.closeCode !== null);
  expect(socket.closeCode).toBe(CLOSE_CODES.badMessage);
  await openAs(pageId, 'Ana');
});

test('a ninth connection sees the page, then is told it is full', async () => {
  const pageId = await server.createPage();
  const ana = await openAs(pageId, 'Ana');
  await ana.socket.send(change(setTitle('Still readable')));
  await ana.socket.next('changes');
  for (let i = 1; i < LIMITS.connectionsPerPage; i++) await open(pageId);
  const { socket } = await open(pageId, ana.token);
  expect((await socket.next('changes')).changes).toHaveLength(1);
  await until('the connection to close', () => socket.closeCode !== null);
  expect(socket.closeCode).toBe(CLOSE_CODES.pageBusy);
});

test('a thirteenth author can read but not join', async () => {
  const pageId = await server.createPage();
  for (let i = 0; i < LIMITS.authorsPerPage; i++) {
    const { socket } = await openAs(pageId, `Person ${i}`);
    socket.close();
    await until('the connection to close', () => socket.closeCode !== null);
  }
  const { socket } = await open(pageId);
  await socket.next('ready');
  await socket.send({ kind: 'join', name: 'Late' });
  expect((await socket.next('join-refused')).reason).toContain('read');
});

test('cursors reach others, are not stored, and disappear when someone leaves', async () => {
  const pageId = await server.createPage();
  const ana = await openAs(pageId, 'Ana');
  const ben = await openAs(pageId, 'Ben');
  const spot = { section: 'header', field: 'title', x: 0.5, y: 0.25 };
  await ana.socket.send({ kind: 'cursor', spot });
  expect(await ben.socket.next('cursor')).toEqual({ kind: 'cursor', author: ana.you.id, spot });
  for (let i = 0; i < 100; i++) await ana.socket.send({ kind: 'cursor', spot });
  await pause(300);
  expect(ben.socket.received.filter(message => message.kind === 'cursor').length).toBeLessThanOrEqual(LIMITS.cursorsPerSecondAccepted * 2);
  ben.socket.received.length = 0;
  ana.socket.close();
  expect((await ben.socket.next('cursor')).spot).toBeNull();
});

test('everyone learns who has a line open, even someone who arrives later', async () => {
  const pageId = await server.createPage();
  const ana = await openAs(pageId, 'Ana');
  const ben = await openAs(pageId, 'Ben');
  const line = { section: 'header', field: 'title' };
  await ana.socket.send({ kind: 'writing', line: { ...line, text: 'half a wo' } });
  expect(await ben.socket.next('writing')).toEqual({ kind: 'writing', author: ana.you.id, line });
  const late = await open(pageId);
  expect(await late.socket.next('writing')).toEqual({ kind: 'writing', author: ana.you.id, line });
  ana.socket.close();
  expect((await ben.socket.next('writing')).line).toBeNull();
});

test('two people with the same name can be told apart', async () => {
  const pageId = await server.createPage();
  const names = [];
  for (const name of ['Ana', 'ana', 'Ana']) names.push((await openAs(pageId, name)).you.name);
  expect(names).toEqual(['Ana', 'ana 2', 'Ana 3']);
  const long = 'x'.repeat(LIMITS.nameLength);
  await openAs(pageId, long);
  expect((await openAs(pageId, long)).you.name.length).toBeLessThanOrEqual(LIMITS.nameLength);
});
