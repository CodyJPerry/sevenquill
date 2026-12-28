import { afterAll, beforeAll, expect, test } from 'vitest';
import { DesignConnection } from '../../src/client/design/connection';
import { LIMITS } from '../../src/shared/limits';
import { CLOSE_CODES } from '../../src/shared/messages';
import { type DesignAnswer, WRONG_KEY } from '../../src/shared/mix/messages';
import { pause, TestServer, until } from './helpers';

// Runs with the real limits.
const PORT = 8803;
const server = new TestServer(PORT);
beforeAll(() => server.start(), 60_000);
afterAll(() => server.remove());

const LOOK = { type: 'look', look: { palette: 'ember', type: 'loud', shape: 'soft', art: 'discs' } } as const;
const promise = (body: string) => ({ type: 'block', kind: 'promise', layout: 'shout', words: { body } }) as const;
const profile = (name: string) => ({ name, style: 'plain', view: 'You believe less is more.' });
const addressOf = (pageId: string) => `ws://localhost:${PORT}/api/designs/${pageId}/socket`;

async function createDesign() {
  const response = await fetch(`http://localhost:${PORT}/api/designs`, { method: 'POST' });
  return (await response.json()) as { pageId: string; teamKey: string };
}
function connect(pageId: string, teamKey?: string) {
  const refusals: string[] = [];
  const connection = new DesignConnection({ socketAddress: addressOf(pageId), teamKey, onRefused: reason => refusals.push(reason) });
  connection.start();
  return Object.assign(connection, { refusals });
}
async function openTeam(...names: string[]) {
  const page = await createDesign();
  const helper = connect(page.pageId, page.teamKey);
  const { designers } = await helper.register('A pottery studio', names.map(profile));
  return { ...page, helper, designers };
}
/** A bare connection that can send anything. */
async function openRaw(pageId: string, key?: string) {
  const socket = new WebSocket(addressOf(pageId));
  const received: DesignAnswer[] = [];
  const raw = { received, closeCode: null as number | null, send: (message: unknown) => socket.send(JSON.stringify(message)), close: () => socket.close() };
  socket.onmessage = event => void received.push(JSON.parse(event.data as string));
  socket.onclose = event => void (raw.closeCode = event.code);
  await new Promise(resolve => (socket.onopen = resolve));
  raw.send({ kind: 'hello', since: 0, key });
  await until('an answer', () => raw.closeCode !== null || received.some(({ kind }) => kind === 'ready'));
  return raw;
}
const changesIn = (received: DesignAnswer[]) => received.flatMap(answer => (answer.kind === 'changes' ? answer.changes : []));
const refusalsIn = (received: DesignAnswer[]) => received.filter(answer => answer.kind === 'refused');

test('everyone watching sees the team, its work and its progress, early or late', async () => {
  const { pageId, helper, designers: [ada, bo] } = await openTeam('Ada', 'Bo');
  const early = connect(pageId);
  await early.until(({ status }) => status === 'live');
  helper.setProgress(ada!.id, 'working');
  helper.submit(ada!.id, LOOK);
  helper.submit(ada!.id, promise('Bring an apron.'));
  helper.setProgress(ada!.id, 'done');
  await early.until(({ team }) => team?.progress[ada!.id] === 'done');
  const late = connect(pageId);
  await late.until(({ loaded }) => loaded);
  expect(late.getState().changes).toEqual(early.getState().changes);
  expect(late.getState().changes.map(({ seq, author, type }) => [seq, author, type])).toEqual([[1, ada!.id, 'look'], [2, ada!.id, 'block']]);
  expect(late.getState().team).toMatchObject({ request: 'A pottery studio', progress: { [ada!.id]: 'done', [bo!.id]: 'waiting' } });
});

test('without the team key, a visitor can only watch', async () => {
  const { pageId, designers: [ada] } = await openTeam('Ada');
  const visitor = await openRaw(pageId);
  visitor.send({ kind: 'change', ref: 'visitor-0001', designer: ada!.id, draft: LOOK });
  visitor.send({ kind: 'team', request: 'Mine now', designers: [profile('Eve')] });
  visitor.send({ kind: 'progress', designer: ada!.id, progress: 'done' });
  await until('three refusals', () => refusalsIn(visitor.received).length === 3);
  const after = await openRaw(pageId);
  expect(changesIn(after.received)).toEqual([]);
  expect(after.received[0]).toMatchObject({ team: { request: 'A pottery studio', designers: [{ name: 'Ada' }], progress: { [ada!.id]: 'waiting' } } });
  expect((await openRaw(pageId, 'a-guessed-key')).closeCode).toBe(WRONG_KEY);
});

test('one page’s key is no use on another page', async () => {
  const mine = await openTeam('Ada');
  const theirs = await openTeam('Bo');
  expect((await openRaw(theirs.pageId, mine.teamKey)).closeCode).toBe(WRONG_KEY);
});

test('the team speaks only for its own designers, and only adds to their sheets', async () => {
  const { pageId, teamKey, helper, designers: [ada] } = await openTeam('Ada');
  const other = await openTeam('Bo');
  helper.stop();
  const team = await openRaw(pageId, teamKey);
  const attempts = [
    { designer: other.designers[0]!.id, draft: LOOK },
    { designer: 'someone-else', draft: LOOK },
    { designer: ada!.id, draft: { type: 'pick', version: 'version-0001', above: [] } },
    { designer: ada!.id, draft: { type: 'remove', kind: 'header' } },
    { designer: ada!.id, draft: { type: 'set', version: 'version-0001', field: 'title', value: 'Hi' } },
    { designer: ada!.id, draft: { ...promise('Hello'), layout: '<script>' } },
    { designer: ada!.id, draft: promise('x'.repeat(151)) },
  ];
  attempts.forEach((attempt, i) => team.send({ kind: 'change', ref: `attempt-${i}000`, ...attempt }));
  await until('every refusal', () => refusalsIn(team.received).length === attempts.length);
  // Anything extra is dropped, so a claimed author or place in the order means nothing.
  team.send({ kind: 'change', ref: 'honest-0001', designer: ada!.id, author: 'eve', seq: 99, draft: { ...promise('Hello'), author: 'eve', seq: 99, style: 'color:red' } });
  await until('the change', () => changesIn(team.received).length === 1);
  const [{ at, ...stored }] = changesIn(team.received) as [ReturnType<typeof changesIn>[number]];
  expect(at).toBeGreaterThan(0);
  expect(stored).toEqual({ ...promise('Hello'), seq: 1, ref: 'honest-0001', author: ada!.id });
});

test('the same change sent twice is stored once', async () => {
  const { pageId, teamKey, helper, designers: [ada] } = await openTeam('Ada');
  helper.stop();
  const team = await openRaw(pageId, teamKey);
  for (let i = 0; i < 2; i++) team.send({ kind: 'change', ref: 'same-00001', designer: ada!.id, draft: LOOK });
  await until('both answers', () => changesIn(team.received).length === 2);
  expect(changesIn((await openRaw(pageId)).received)).toHaveLength(1);
});

test('a page takes one team, up to the limit, each with their own name', async () => {
  const { helper } = await openTeam('Ada');
  await expect(helper.register('Again', [profile('Bo')])).resolves.toMatchObject({ designers: [{ name: 'Ada' }] });
  await until('a refusal', () => helper.refusals.length === 1);

  const { pageId, teamKey } = await createDesign();
  const team = await openRaw(pageId, teamKey);
  const crowd = Array.from({ length: LIMITS.designersPerPage + 1 }, (_, i) => profile(`Designer ${i}`));
  for (const designers of [crowd, [], [profile('Ada'), profile('ada')], [{ name: 'Ada' }]]) team.send({ kind: 'team', request: 'A studio', designers });
  await until('four refusals', () => refusalsIn(team.received).length === 4);
  team.send({ kind: 'team', request: 'A studio', designers: crowd.slice(1) });
  await until('the team', () => team.received.some(({ kind }) => kind === 'team'));
});

test('a page full of viewers still has room for its team', async () => {
  const { pageId, teamKey } = await createDesign();
  const viewers = await Promise.all(Array.from({ length: LIMITS.connectionsPerPage }, () => openRaw(pageId)));
  expect(viewers.every(({ closeCode }) => closeCode === null)).toBe(true);
  expect((await openRaw(pageId)).closeCode).toBe(CLOSE_CODES.pageBusy);
  expect((await openRaw(pageId, teamKey)).closeCode).toBeNull();
});

test('if the helper vanishes its designers show as stopped, and carry on if it comes back', async () => {
  const { pageId, teamKey, helper, designers: [ada, bo] } = await openTeam('Ada', 'Bo');
  const viewer = connect(pageId);
  helper.setProgress(ada!.id, 'done');
  helper.setProgress(bo!.id, 'working');
  await viewer.until(({ team }) => team?.progress[bo!.id] === 'working');
  helper.stop();
  await viewer.until(({ team }) => team?.progress[bo!.id] === 'stopped');
  expect(viewer.getState().team!.progress[ada!.id]).toBe('done');
  // Work finished while disconnected is sent on return, before the news that it's done.
  helper.submit(bo!.id, LOOK);
  helper.setProgress(bo!.id, 'done');
  helper.start();
  await viewer.until(({ team }) => team?.progress[bo!.id] === 'done');
  expect(viewer.getState().changes).toHaveLength(1);
  expect((await openRaw(pageId, teamKey)).closeCode).toBeNull();
});

test('a guessed address has no page, and one kind of page never opens as the other', async () => {
  const { pageId } = await createDesign();
  expect((await openRaw('a'.repeat(22))).closeCode).toBe(CLOSE_CODES.pageMissing);
  expect((await openRaw(await server.createPage())).closeCode).toBe(CLOSE_CODES.pageMissing);
  const asOldPage = server.browser(pageId);
  asOldPage.start();
  await until('the old page to be missing', () => asOldPage.getState().status === 'missing');
});

test('the public server has no way to start a designer', async () => {
  for (const path of ['/team', '/build', '/change', '/api/team', '/api/build', '/api/designs/build']) {
    expect((await fetch(`http://localhost:${PORT}${path}`, { method: 'POST', body: '{"request":"A studio","count":3}' })).status).toBe(404);
  }
});

// Last, because it stops the server the other tests use.
test('nothing is lost in a crash', async () => {
  const { pageId, helper, designers: [ada] } = await openTeam('Ada');
  helper.submit(ada!.id, LOOK);
  helper.submit(ada!.id, promise('Bring an apron.'));
  await helper.until(({ changes }) => changes.length === 2);
  const before = helper.getState();
  await server.kill();
  helper.submit(ada!.id, promise('Written while it was down.'));
  await server.start();
  await helper.until(({ changes }) => changes.length === 3, 20_000);
  await pause(100);
  const after = await openRaw(pageId);
  expect(changesIn(after.received).slice(0, 2)).toEqual(before.changes);
  expect(changesIn(after.received)).toHaveLength(3);
}, 60_000);
