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

test('without the team key, a visitor can’t touch a designer’s sheet', async () => {
  const { pageId, designers: [ada] } = await openTeam('Ada');
  const visitor = await openRaw(pageId);
  visitor.send({ kind: 'join' });
  await until('a place', () => visitor.received.some(({ kind }) => kind === 'joined'));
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

/** A page with Ada's look, promise and a second version of it, and Bo's promise. */
async function openFinished() {
  const page = await openTeam('Ada', 'Bo');
  const [ada, bo] = page.designers;
  for (const [designer, draft] of [[ada, LOOK], [ada, promise('First')], [ada, promise('Second')], [bo, promise('Other')]] as const) page.helper.submit(designer!.id, draft);
  await page.helper.until(({ changes }) => changes.length === 4);
  const [look, first, second, other] = page.helper.getState().changes.map(({ ref }) => ref);
  return { ...page, look: look!, first: first!, second: second!, other: other! };
}
const pick = (version: string) => ({ type: 'pick', version, above: ['header'] }) as const;

test('everyone builds one page together, and each pick keeps its version', async () => {
  const { pageId, first, look } = await openFinished();
  const [mine, theirs] = [connect(pageId), connect(pageId)];
  await Promise.all([mine, theirs].map(one => one.until(({ status }) => status === 'live')));
  mine.mix(pick(first));
  expect(mine.getState().pending).toHaveLength(1);
  await theirs.until(({ changes }) => changes.length === 5);
  theirs.mix({ type: 'pick-look', part: 'colors', version: look });
  theirs.mix({ type: 'remove', kind: 'promise' });
  await mine.until(({ changes }) => changes.length === 7);
  await theirs.until(({ pending }) => pending.length === 0);
  expect(mine.getState().changes).toEqual(theirs.getState().changes);
  const made = mine.getState().changes.slice(4);
  expect(made[0]).toMatchObject(pick(first));
  expect(new Set(made.map(({ author }) => author)).size).toBe(2);
});

test('someone who comes back is the same person, and their picks sent while offline arrive once', async () => {
  const { pageId, first, second } = await openFinished();
  let token: string | null = null;
  const open = () => new DesignConnection({ socketAddress: addressOf(pageId), token: { load: () => token, save: given => void (token = given) } });
  const before = open();
  before.start();
  before.mix(pick(first));
  await before.until(({ changes }) => changes.length === 5);
  before.stop();
  before.mix(pick(second));
  before.start();
  await before.until(({ changes, pending }) => changes.length === 6 && !pending.length);
  const later = open();
  later.start();
  await later.until(({ loaded }) => loaded);
  later.mix({ type: 'remove', kind: 'promise' });
  await later.until(({ changes }) => changes.length === 7);
  expect(new Set(later.getState().changes.slice(4).map(({ author }) => author)).size).toBe(1);
});

test('people can only build the page from what is really there', async () => {
  const { pageId, teamKey, helper, designers: [ada], look, first } = await openFinished();
  const visitor = await openRaw(pageId);
  visitor.send({ kind: 'change', ref: 'too-early-1', draft: pick(first) });
  await until('a refusal before joining', () => refusalsIn(visitor.received).length === 1);
  visitor.send({ kind: 'join' });
  visitor.send({ kind: 'join' });
  await until('a place', () => visitor.received.some(({ kind }) => kind === 'joined'));
  const attempts = [
    LOOK, promise('Mine'), pick('no-such-version'), pick(look), { ...pick(first), above: ['promise'] }, { ...pick(first), above: ['<b>'] }, { ...pick(first), above: ['story', 'story'] },
    { type: 'pick-look', part: 'colors', version: first }, { type: 'pick-look', part: 'fonts', version: look }, { type: 'remove', kind: 'constructor' },
    { type: 'set', version: first, field: 'body', value: 'Hi' }, { type: 'move', kind: 'promise', above: [] }, null,
  ];
  attempts.forEach((draft, i) => visitor.send({ kind: 'change', ref: `attempt-${i}00`, draft }));
  await until('every refusal', () => refusalsIn(visitor.received).length === attempts.length + 1);
  visitor.send({ kind: 'change', ref: 'honest-pick', author: ada!.id, designer: ada!.id, draft: { ...pick(first), author: ada!.id, seq: 1 } });
  await until('the pick', () => changesIn(visitor.received).length === 5);
  const joined = visitor.received.filter(({ kind }) => kind === 'joined') as Extract<DesignAnswer, { kind: 'joined' }>[];
  expect(joined).toHaveLength(1);
  const { at: _at, ...stored } = changesIn(visitor.received).at(-1)!;
  expect(stored).toEqual({ ...pick(first), seq: 5, ref: 'honest-pick', author: joined[0]!.you });

  // The helper can't pose as a person either.
  helper.stop();
  const team = await openRaw(pageId, teamKey);
  team.send({ kind: 'join' });
  team.send({ kind: 'change', ref: 'team-pick-1', designer: ada!.id, draft: pick(first) });
  await until('a refusal', () => refusalsIn(team.received).length === 1);
  expect(team.received.some(({ kind }) => kind === 'joined')).toBe(false);
});

test('a page takes only so many people, and says so', async () => {
  const { pageId, first } = await openFinished();
  for (let i = 0; i < LIMITS.authorsPerPage; i++) {
    const guest = await openRaw(pageId);
    guest.send({ kind: 'join' });
    await until('a place', () => guest.received.some(({ kind }) => kind === 'joined'));
    guest.close();
  }
  const late = connect(pageId);
  late.mix(pick(first));
  await late.until(({ problem }) => problem !== null);
  expect(late.getState()).toMatchObject({ pending: [], problem: expect.stringContaining('look but not pick') });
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
