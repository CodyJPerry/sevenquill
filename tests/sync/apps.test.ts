import { afterAll, beforeAll, expect, test } from 'vitest';
import type { Ask } from '../../designers/claude';
import { type Measure, Studio } from '../../designers/studio';
import { AppConnection } from '../../src/client/apps/app-connection';
import type { AppDraft } from '../../src/shared/blueprint/changes';
import { LIMITS } from '../../src/shared/limits';
import { CLOSE_CODES } from '../../src/shared/messages';
import { type TeamAnswer, WRONG_KEY } from '../../src/shared/team-messages';
import { BLUEPRINT, LOOK, PROGRAM, SHELL, TOP, todo } from '../pretend/app.mjs';
import { TestServer, until } from './helpers';

const PORT = 8804;
const SITE = `http://localhost:${PORT}`;
const server = new TestServer(PORT);
beforeAll(() => server.start(), 60_000);
afterAll(() => server.remove());

const PLAN = { blueprint: BLUEPRINT, program: PROGRAM };
const profile = (name: string) => ({ name, style: 'plain', view: 'You believe less is more.' });
const part = (hello: string) => ({ type: 'part', part: 'todo', html: todo(hello) }) as const;
const addressOf = (pageId: string) => `ws://localhost:${PORT}/api/apps/${pageId}/socket`;

const createApp = async () => (await (await fetch(`${SITE}/api/apps`, { method: 'POST' })).json()) as { pageId: string; teamKey: string };
function connect(pageId: string, teamKey?: string) {
  const refusals: string[] = [];
  const connection = new AppConnection({ socketAddress: addressOf(pageId), teamKey, onRefused: reason => refusals.push(reason) });
  connection.start();
  return Object.assign(connection, { refusals });
}
async function openTeam(...names: string[]) {
  const page = await createApp();
  const helper = connect(page.pageId, page.teamKey);
  const { designers } = await helper.register('A pottery studio', names.map(profile));
  return { ...page, helper, designers };
}
async function openRaw(pageId: string, key?: string) {
  const socket = new WebSocket(addressOf(pageId));
  const received: TeamAnswer<AppDraft>[] = [];
  const raw = { received, closeCode: null as number | null, send: (message: unknown) => socket.send(JSON.stringify(message)) };
  socket.onmessage = event => void received.push(JSON.parse(event.data as string));
  socket.onclose = event => void (raw.closeCode = event.code);
  await new Promise(resolve => (socket.onopen = resolve));
  raw.send({ kind: 'hello', since: 0, key });
  await until('an answer', () => raw.closeCode !== null || received.some(({ kind }) => kind === 'ready'));
  return raw;
}
const changesIn = (received: TeamAnswer<AppDraft>[]) => received.flatMap(answer => (answer.kind === 'changes' ? answer.changes : []));
const refusalsIn = (received: TeamAnswer<AppDraft>[]) => received.flatMap(answer => (answer.kind === 'refused' ? [answer.reason] : []));

test('everyone sees the same plan and parts, early or late, and a repair is a newer version', async () => {
  const { pageId, helper, designers: [ada] } = await openTeam('Ada');
  const early = connect(pageId);
  await early.until(({ status }) => status === 'live');
  await helper.setPlan(PLAN);
  for (const draft of [{ type: 'look', look: LOOK }, { type: 'shell', css: SHELL }, part('First'), part('Repaired')] as const) helper.submit(ada!.id, draft);
  helper.setProgress(ada!.id, 'flawed');
  await early.until(({ team }) => team?.progress[ada!.id] === 'flawed');
  const late = connect(pageId);
  await late.until(({ loaded }) => loaded);
  expect(late.getState().plan).toEqual(PLAN);
  expect(late.getState().changes).toEqual(early.getState().changes);
  expect(late.getState().changes.map(({ seq, type }) => [seq, type])).toEqual([[1, 'look'], [2, 'shell'], [3, 'part'], [4, 'part']]);
});

test('without the team key, nobody can plan, design, or say what a designer is doing', async () => {
  const { pageId, helper, designers: [ada] } = await openTeam('Ada');
  await helper.setPlan(PLAN);
  const visitor = await openRaw(pageId);
  const draft = part('Mine');
  visitor.send({ kind: 'join' });
  await until('a place', () => visitor.received.some(({ kind }) => kind === 'joined'));
  visitor.send({ kind: 'plan', ...PLAN });
  visitor.send({ kind: 'doing', doing: { designer: ada!.id, step: 'drawing', part: 'top', text: 'boo' } });
  visitor.send({ kind: 'progress', designer: ada!.id, progress: 'done' });
  visitor.send({ kind: 'change', ref: 'visitor-0001', designer: ada!.id, draft });
  await until('refusals', () => refusalsIn(visitor.received).length === 4);
  const after = await openRaw(pageId);
  expect(changesIn(after.received)).toEqual([]);
  expect(after.received[0]).toMatchObject({ team: { progress: { [ada!.id]: 'waiting' } } });
  expect(helper.getState().doing).toEqual({});
  expect((await openRaw(pageId, 'a-guessed-key')).closeCode).toBe(WRONG_KEY);
});

test('the room checks everything against the blueprint itself, even from the team', async () => {
  const { pageId, teamKey, helper, designers: [ada] } = await openTeam('Ada');
  helper.stop();
  const team = await openRaw(pageId, teamKey);
  const send = (draft: unknown, designer = ada!.id, ref: string = crypto.randomUUID()) => team.send({ kind: 'change', ref, designer, draft });
  send(part('Too early'));
  team.send({ kind: 'plan', blueprint: { ...BLUEPRINT, kind: 'poster' }, program: PROGRAM });
  team.send({ kind: 'plan', blueprint: BLUEPRINT, program: 'x'.repeat(LIMITS.app.programLength + 1) });
  await until('three refusals', () => refusalsIn(team.received).length === 3);
  expect(refusalsIn(team.received)[0]).toContain('plan has to come first');
  team.send({ kind: 'plan', ...PLAN });
  await until('the plan', () => team.received.some(({ kind }) => kind === 'plan'));
  const attempts = [
    { ...part('x'), html: `${todo('x')}<script>x</script>` }, { ...part('x'), html: `${todo('x')}<img src="//example.com">` }, { ...part('x'), part: 'nowhere' },
    { type: 'look', look: { ...LOOK, display: 'Comic Sans' } }, { type: 'shell', css: '.shell{background:url(//example.com)}' }, { type: 'pick', version: 'version-0001' }, null,
  ];
  attempts.forEach(draft => send(draft));
  send(part('x'), 'someone-else');
  team.send({ kind: 'plan', ...PLAN });
  await until('every refusal', () => refusalsIn(team.received).length === 3 + attempts.length + 2);
  expect(refusalsIn(team.received).at(-1)).toContain('already has its plan');
  send({ ...part('Honest'), author: 'eve', seq: 99 }, ada!.id, 'honest-0001');
  await until('the change', () => changesIn(team.received).length === 1);
  expect(changesIn(team.received)[0]).toEqual({ ...part('Honest'), seq: 1, ref: 'honest-0001', author: ada!.id, at: expect.any(Number) });
});

test('picks are shared, survive reconnecting, and belong to whoever made them', async () => {
  const { pageId, helper, designers: [ada, bo] } = await openTeam('Ada', 'Bo');
  await helper.setPlan(PLAN);
  for (const { id } of [ada!, bo!]) for (const draft of [{ type: 'look', look: LOOK }, { type: 'shell', css: SHELL }, part(id)] as const) helper.submit(id, draft);
  await helper.settled();
  const ana = connect(pageId), ben = connect(pageId);
  await ana.until(({ changes }) => changes.length === 6);
  const partOf = (designer: string) => ana.getState().changes.find(change => change.type === 'part' && change.author === designer)!.ref;
  ana.mix({ type: 'pick', versions: [partOf(ada!.id)] });
  await ben.until(({ changes }) => changes.length === 7);
  ben.mix({ type: 'pick', versions: [partOf(bo!.id)] });
  await ana.until(({ changes }) => changes.length === 8);
  ana.stop();
  ana.mix({ type: 'remove', part: 'todo' });
  ana.start();
  await ben.until(({ changes }) => changes.length === 9);
  await ana.settled();
  const late = connect(pageId);
  await late.until(({ loaded }) => loaded);
  expect(late.getState().changes).toEqual(ana.getState().changes);
  const [first, second, third] = late.getState().changes.slice(6);
  expect(new Set([first!.author, second!.author, ada!.id, bo!.id]).size).toBe(4);
  expect(first!.author).not.toBe('');
  expect(third).toMatchObject({ type: 'remove', part: 'todo' });
});

test('people can’t design, designers can’t pick, and a bad pick is refused', async () => {
  const { pageId, helper, designers: [ada] } = await openTeam('Ada');
  await helper.setPlan(PLAN);
  helper.submit(ada!.id, part('Real'));
  await helper.settled();
  const real = helper.getState().changes[0]!.ref;
  helper.submit(ada!.id, { type: 'pick', versions: [real] } as unknown as AppDraft);
  await until('the team’s refusal', () => helper.refusals.length === 1);
  const visitor = await openRaw(pageId);
  visitor.send({ kind: 'join' });
  await until('a place', () => visitor.received.some(({ kind }) => kind === 'joined'));
  const attempts = [part('Mine'), { type: 'look', look: LOOK }, { type: 'pick', versions: ['made-up-ref'] }, { type: 'pick', versions: [real, real] }, { type: 'wear', what: 'colors', version: real }, { type: 'remove', part: 'nowhere' }];
  attempts.forEach((draft, i) => visitor.send({ kind: 'change', ref: `attempt-${i}00`, author: ada!.id, draft }));
  await until('every refusal', () => refusalsIn(visitor.received).length === attempts.length);
  expect(changesIn((await openRaw(pageId)).received)).toHaveLength(1);
});

test('half-written work is passed on to whoever is watching, and never kept', async () => {
  const { pageId, helper, designers: [ada] } = await openTeam('Ada');
  const viewer = connect(pageId);
  await viewer.until(({ status }) => status === 'live');
  helper.tell({ designer: null, step: 'planning', part: null, text: '{"name"' });
  helper.tell({ designer: ada!.id, step: 'drawing', part: 'top', text: '<div' });
  helper.tell({ designer: 'someone-else', step: 'drawing', part: 'top', text: '<b' });
  helper.setProgress(ada!.id, 'working');
  await viewer.until(({ team }) => team?.progress[ada!.id] === 'working');
  expect(Object.values(viewer.getState().doing).map(({ text }) => text)).toEqual(['{"name"', '<div']);
  expect((await openRaw(pageId)).received.some(({ kind }) => kind === 'doing')).toBe(false);
});

test('if the helper vanishes, finished work says it wasn’t checked and the rest says it stopped', async () => {
  const { pageId, helper, designers: [ada, bo, cleo] } = await openTeam('Ada', 'Bo', 'Cleo');
  const viewer = connect(pageId);
  helper.setProgress(ada!.id, 'checking');
  helper.setProgress(bo!.id, 'working');
  helper.setProgress(cleo!.id, 'done');
  await viewer.until(({ team }) => team?.progress[cleo!.id] === 'done');
  helper.stop();
  await viewer.until(({ team }) => team?.progress[bo!.id] === 'stopped');
  expect(viewer.getState().team!.progress).toEqual({ [ada!.id]: 'unchecked', [bo!.id]: 'stopped', [cleo!.id]: 'done' });
});

test('a plan and work finished while disconnected arrive once, in order', async () => {
  const { pageId, helper, designers: [ada] } = await openTeam('Ada');
  helper.stop();
  const planned = helper.setPlan(PLAN);
  helper.submit(ada!.id, part('Offline'));
  helper.start();
  await planned;
  await helper.settled();
  expect(helper.refusals).toEqual([]);
  expect(changesIn((await openRaw(pageId)).received)).toHaveLength(1);
});

test('app pages open only as app pages', async () => {
  const { pageId } = await createApp();
  const design = (await (await fetch(`${SITE}/api/designs`, { method: 'POST' })).json()) as { pageId: string };
  expect((await openRaw(design.pageId)).closeCode).toBe(CLOSE_CODES.pageMissing);
  const asOldPage = server.browser(pageId);
  asOldPage.start();
  await until('the old page to be missing', () => asOldPage.getState().status === 'missing');
});

/** A whole run with a scripted Claude Code and a pretend measuring browser. */
async function run(measure: Partial<Measure>, onRepair = todo('Repaired')) {
  let repairs = 0;
  const section = (name: string, body: string) => `=== ${name}\n${body}\n`;
  const ask: Ask = async ({ system, input }) => {
    if (system.startsWith('You plan')) return { text: section('blueprint', JSON.stringify(BLUEPRINT)) + section('program', PROGRAM), cost: 0 };
    if (input.includes('You are Bo,')) throw new Error('Bo lost the thread.');
    if (input.includes('Measured problems in')) { repairs++; return { text: section('part:todo', onRepair), cost: 0 }; }
    return { text: section('look', JSON.stringify(LOOK)) + section('shell', SHELL) + section('part:top', TOP) + section('part:todo', todo('First')), cost: 0 };
  };
  const studio = new Studio(SITE, ask, '', { tryPlan: async () => ({ ok: true, value: '{}' }), checkPart: async () => [], close: async () => {}, ...measure });
  const link = await studio.build('A studio', [profile('Ada'), profile('Bo')]);
  await until('the team to finish', () => studio.state().project!.took.all !== undefined);
  const page = await openRaw(link.split('/').at(-1)!);
  const lists = changesIn(page.received).flatMap(change => (change.type === 'part' && change.part === 'todo' ? [change.html] : []));
  const { designers } = studio.state().project!;
  await studio.close();
  return { designers, lists, repairs };
}
const isRepaired = (html: string) => html.includes('Repaired');

test('a part with problems is repaired once, and one failure stops nobody else', async () => {
  const { designers, lists, repairs } = await run({ checkPart: async ({ part: { id }, html }) => (id === 'todo' && !isRepaired(html) ? ['“First” is cut off'] : []) });
  expect(designers).toMatchObject([{ name: 'Ada', progress: 'done', problem: null }, { name: 'Bo', progress: 'stopped', problem: 'Bo lost the thread.' }]);
  expect(lists).toEqual([todo('First'), todo('Repaired')]);
  expect(repairs).toBe(1);
});

test('a repair that’s no better is thrown away, and the design says what’s still wrong', async () => {
  const { designers, lists, repairs } = await run({ checkPart: async ({ part: { id }, html }) => (id === 'todo' ? (isRepaired(html) ? ['a', 'b'] : ['“First” is cut off']) : []) });
  expect(designers[0]).toMatchObject({ progress: 'flawed', problem: 'Still not right: To do. For example: “First” is cut off' });
  expect(lists).toEqual([todo('First')]);
  expect(repairs).toBe(1);
});

test('a design that couldn’t be checked says so', async () => {
  const fail = async () => { throw new Error('No browser here'); };
  const { designers, lists } = await run({ tryPlan: fail, checkPart: fail });
  expect(designers[0]).toMatchObject({ progress: 'unchecked', problem: 'No browser here' });
  expect(lists).toHaveLength(1);
});

test('a visitor’s copy of a saved app is made from the server’s own designs, with their first pick', async () => {
  const copy = (name: string, body: unknown) => fetch(`${SITE}/api/saved/${name}`, { method: 'POST', body: JSON.stringify(body) });
  const answer = await copy('headroom', { base: 'Sorrel', parts: { history: 'Brix' } });
  const made = (await answer.json()) as { pageId: string; token: string };
  expect([answer.status, Object.keys(made).toSorted()]).toEqual([201, ['pageId', 'token']]);
  const socket = await openRaw(made.pageId, undefined);
  const changes = changesIn(socket.received) as unknown as { ref: string; author: string; type: string; part?: string; versions?: string[] }[];
  const team = socket.received.flatMap(message => (message.kind === 'welcome' ? [message.team!] : []))[0]!;
  const nameOf = (id: string) => team.designers.find(designer => designer.id === id)?.name;
  const pick = changes.at(-1)!;
  expect(nameOf(pick.author)).toBeUndefined();
  expect(pick.versions!.map(ref => changes.find(change => change.ref === ref)!).map(({ type, part, author }) => [part ?? type, nameOf(author)])).toEqual(expect.arrayContaining([['look', 'Sorrel'], ['shell', 'Sorrel'], ['history', 'Brix'], ['status', 'Sorrel']]));
  expect(Object.values(team.progress).every(progress => progress === 'done')).toBe(true);

  // The token is really theirs: with it, they can go on picking as the same person.
  const mine = new AppConnection({ socketAddress: addressOf(made.pageId), token: { load: () => made.token, save: () => {} } });
  mine.start();
  await mine.until(({ loaded }) => loaded);
  mine.mix({ type: 'remove', part: 'history' });
  const after = await mine.until(({ changes }) => changes.at(-1)?.type === 'remove');
  expect(after.changes.at(-1)!.author).toBe(pick.author);
  mine.stop();

  for (const [name, body] of [['nothing', { base: 'Sorrel', parts: {} }], ['headroom', { base: 'Eve', parts: {} }], ['headroom', { base: 'Sorrel', parts: { made: 'Brix' } }], ['headroom', { base: 'Sorrel', parts: { history: '<b>' } }], ['headroom', null]] as const) expect((await copy(name, body)).status).toBe(400);
});
