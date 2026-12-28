import { afterAll, beforeAll, expect, test } from 'vitest';
import { AppConnection } from '../../src/client/apps/app-connection';
import { buildAppMix } from '../../src/shared/blueprint/app-mix';
import type { Choice, MadeApp } from '../../src/shared/blueprint/made-app';
import { loadSaved } from '../../src/shared/saved-builds';
import { TestServer, until } from './helpers';

const PORT = 8806;
const SITE = `http://localhost:${PORT}`;
const server = new TestServer(PORT);
beforeAll(() => server.start(), 60_000);
afterAll(() => server.remove());

const post = (path: string, body: unknown = {}) => fetch(`${SITE}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
function connect(pageId: string, token: string | null) {
  let saved = token;
  const connection = new AppConnection({ socketAddress: `ws://localhost:${PORT}/api/apps/${pageId}/socket`, token: { load: () => saved, save: next => { saved = next; } } });
  connection.start();
  return connection;
}
async function openCopy() {
  const { pageId, token } = (await (await post('/api/saved/headroom', { base: 'Brix', parts: { add: 'Mallow' } })).json()) as { pageId: string; token: string };
  const mine = connect(pageId, token);
  await mine.until(({ loaded }) => loaded);
  return { pageId, token, mine };
}
function choiceOf(connection: AppConnection): Choice {
  const { picked, wornVersions: { colors, type, shell } } = buildAppMix(connection.getState().changes);
  return { colors: colors!, type: type!, shell: shell!, parts: Object.fromEntries(Object.entries(picked).map(([id, { version }]) => [id, version])) };
}
const wait = (ms: number) => new Promise(done => setTimeout(done, ms));

test('a finished app has its own link, credits, and nothing that leads back to the page', async () => {
  const { pageId, token, mine } = await openCopy(), build = (await loadSaved('headroom'))!;
  const friend = connect(pageId, null);
  await friend.until(({ loaded }) => loaded);
  const vanko = mine.getState().team!.designers.find(({ name }) => name === 'Vanko')!.id;
  mine.mix({ type: 'wear', what: 'type', version: mine.getState().changes.find(change => change.type === 'look' && change.author === vanko)!.ref });
  await mine.settled();
  mine.finish('  Rent   Watch ', choiceOf(mine));
  const { made } = await mine.until(({ finishing }) => finishing.state === 'done');
  expect(made).toMatchObject({ name: 'Rent   Watch', madeId: expect.stringMatching(/^.{22}$/) });
  await friend.until(state => state.made?.madeId === made!.madeId);
  expect(friend.getState().finishing).toEqual({ state: 'idle' });

  const answer = await fetch(`${SITE}/api/made/${made!.madeId}`), text = await answer.text(), app = JSON.parse(text) as MadeApp;
  expect(app.credits).toMatchObject({ colors: 'Brix', type: 'Vanko', shell: 'Brix', parts: { add: 'Mallow', status: 'Brix' } });
  expect(app.designers.map(({ name }) => name)).toEqual(['Brix', 'Mallow', 'Vanko']);
  const by = (name: string) => build.designs.find(design => design.name === name)!;
  expect(app.look).toEqual({ ...by('Brix').look, display: by('Vanko').look.display, text: by('Vanko').look.text, radius: by('Vanko').look.radius });
  expect(app.parts.add).toBe(by('Mallow').parts.add);
  const brief = await fetch(`${SITE}/api/made/${made!.madeId}/brief`), words = await brief.text();
  expect(brief.headers.get('Content-Type')).toContain('text/markdown');
  expect(words).toContain(`${SITE}/made/${made!.madeId}`);
  for (const secret of [pageId, token, vanko]) for (const given of [text, words]) expect(given).not.toContain(secret);

  // Finishing again keeps the link.
  await wait(2_100);
  mine.finish('Rent Watch 2', choiceOf(mine));
  await friend.until(state => state.made?.name === 'Rent Watch 2');
  expect(mine.getState().made!.madeId).toBe(made!.madeId);
});

test('someone else’s version starts where the finished app ended, with every designer to choose from', async () => {
  const { pageId, mine } = await openCopy();
  const vanko = mine.getState().team!.designers.find(({ name }) => name === 'Vanko')!.id;
  mine.mix({ type: 'wear', what: 'type', version: mine.getState().changes.find(change => change.type === 'look' && change.author === vanko)!.ref });
  await mine.settled();
  mine.finish('Rent Watch', choiceOf(mine));
  const { made } = await mine.until(({ finishing }) => finishing.state === 'done');
  // What the page does next is its own business.
  mine.mix({ type: 'remove', part: 'add' });
  await mine.settled();
  const answer = await post(`/api/made/${made!.madeId}`);
  expect(answer.status).toBe(201);
  const theirs = (await answer.json()) as { pageId: string; token: string };
  expect(theirs.pageId).not.toBe(pageId);
  const them = connect(theirs.pageId, theirs.token);
  const { team, changes, made: theirMade } = await them.until(({ loaded }) => loaded);
  expect(team!.designers).toHaveLength(6);
  expect(theirMade).toBeNull();
  const app = (await (await fetch(`${SITE}/api/made/${made!.madeId}`)).json()) as MadeApp, mix = buildAppMix(changes);
  expect({ look: mix.look, shell: mix.shell, parts: mix.parts }).toEqual({ look: app.look, shell: app.shell, parts: app.parts });
  // The token is theirs: they can change their own and it leaves the first page alone.
  them.mix({ type: 'remove', part: 'status' });
  await them.settled();
  expect(buildAppMix(mine.getState().changes).picked.status).toBeDefined();
});

test('nobody can finish with a hole in the app, without a name, without joining, or with work from elsewhere', async () => {
  const { pageId, mine } = await openCopy(), other = await openCopy(), choice = choiceOf(mine);
  const { add: _add, ...some } = choice.parts;
  for (const [name, wrong, reason] of [
    ['', choice, 'name'], ['Rent', { ...choice, parts: some }, 'New expense'], ['Rent', { ...choice, colors: '' }, 'colors'],
    ['Rent', { ...choice, colors: choice.shell }, 'designers'], ['Rent', { ...choice, parts: { ...choice.parts, add: choice.parts.status! } }, 'designers'],
    ['Rent', { ...choice, parts: { ...choice.parts, add: choiceOf(other.mine).parts.add! } }, 'designers'],
  ] as const) {
    mine.finish(name, wrong);
    const { finishing } = await mine.until(state => state.finishing.state === 'failed');
    expect(finishing).toMatchObject({ reason: expect.stringContaining(reason) });
  }
  const socket = new WebSocket(`ws://localhost:${PORT}/api/apps/${pageId}/socket`), heard: { kind: string; reason?: string }[] = [];
  socket.onmessage = ({ data }) => void heard.push(JSON.parse(data as string));
  await new Promise(resolve => (socket.onopen = resolve));
  socket.send(JSON.stringify({ kind: 'hello', since: 0 }));
  await until('ready', () => heard.some(({ kind }) => kind === 'ready'));
  socket.send(JSON.stringify({ kind: 'finish', name: 'Mine now', choice }));
  await until('a refusal', () => heard.some(({ kind, reason }) => kind === 'finish-refused' && reason!.includes('Join')));
  expect(mine.getState().made).toBeNull();
  for (const path of [`/api/made/${'A'.repeat(22)}`, `/api/made/${'A'.repeat(22)}/brief`]) expect((await fetch(`${SITE}${path}`)).status).toBe(404);
  expect((await post(`/api/made/${'A'.repeat(22)}`)).status).toBe(404);
});
