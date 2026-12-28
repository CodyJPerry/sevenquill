import { expect, test } from 'vitest';
import { SharedUse } from '../../src/client/apps/shared-use';
import { describeAppSwitch } from '../../src/client/apps/app-mixing';
import { type AppChange, type AppMix, buildAppMix, readAppPick, type Worn } from '../../src/shared/blueprint/app-mix';
import type { Blueprint } from '../../src/shared/blueprint/blueprint';
import type { Look } from '../../src/shared/blueprint/design';
import { readFromFrame } from '../../src/shared/blueprint/frame-messages';
import { BLUEPRINT as RAW, LOOK } from '../pretend/app.mjs';

const BLUEPRINT = RAW as Blueprint;
/** A look whose every value says whose it is. */
const lookOf = (name: string) => ({ ...LOOK, paper: `${name} paper`, ink: `${name} ink`, display: `${name} display`, text: `${name} text`, radius: `${name} radius` }) as unknown as Look;
const look = (author: string, ref = `${author}-look`): AppChange => ({ type: 'look', look: lookOf(ref), ref, author });
const shell = (author: string, ref = `${author}-shell`): AppChange => ({ type: 'shell', css: ref, ref, author });
const part = (author: string, id: string, ref = `${author}-${id}`): AppChange => ({ type: 'part', part: id, html: ref, ref, author });
let count = 0;
const pick = (...versions: string[]): AppChange => ({ type: 'pick', versions, ref: `pick-${++count}`, author: 'ana' });
const wear = (what: Worn, version: string): AppChange => ({ type: 'wear', what, version, ref: `wear-${++count}`, author: 'ben' });
const remove = (id: string): AppChange => ({ type: 'remove', part: id, ref: `remove-${++count}`, author: 'ben' });
const TEAM = ['ada', 'bo'].flatMap(name => [look(name), shell(name), part(name, 'top'), part(name, 'todo')]);
const without = (...names: string[]) => (designer: string) => names.includes(designer);

test('the first part brings its own look, and later parts never recolor the app', () => {
  const mix = buildAppMix([...TEAM, pick('ada-top'), pick('bo-todo')]);
  expect(mix.parts).toEqual({ top: 'ada-top', todo: 'bo-todo' });
  expect(mix.wornFrom).toEqual({ colors: 'ada', type: 'ada', shell: 'ada' });
  expect(mix.look).toEqual(lookOf('ada-look'));
});

test('colors, type and arrangement can each come from someone else', () => {
  const mix = buildAppMix([...TEAM, pick('ada-top'), wear('type', 'bo-look'), wear('shell', 'bo-shell')]);
  expect(mix.look).toMatchObject({ paper: 'ada-look paper', ink: 'ada-look ink', display: 'bo-look display', radius: 'bo-look radius' });
  expect([mix.shell, mix.wornFrom]).toEqual(['bo-shell', { colors: 'ada', type: 'bo', shell: 'bo' }]);
});

test('taking everything replaces the parts, the look and the arrangement at once', () => {
  const mix = buildAppMix([...TEAM, pick('ada-top'), wear('colors', 'ada-look'), pick('bo-look', 'bo-shell', 'bo-top', 'bo-todo')]);
  expect(mix.parts).toEqual({ top: 'bo-top', todo: 'bo-todo' });
  expect(mix.wornFrom).toEqual({ colors: 'bo', type: 'bo', shell: 'bo' });
});

test('switching a designer off brings back the choice before theirs, and on again changes nothing', () => {
  const changes = [...TEAM, pick('ada-top'), pick('bo-top'), wear('colors', 'bo-look')];
  const off = buildAppMix(changes, without('bo'));
  expect([off.parts.top, off.wornFrom.colors]).toEqual(['ada-top', 'ada']);
  expect(buildAppMix(changes, without('ada', 'bo'))).toMatchObject({ look: null, parts: {} });
  expect(buildAppMix(changes, without())).toEqual(buildAppMix(changes));
});

test('a newer version waits until someone takes it', () => {
  const changes = [...TEAM, pick('ada-top'), part('ada', 'top', 'ada-top-2'), look('ada', 'ada-look-2')];
  const mix = buildAppMix(changes);
  expect([mix.parts.top, mix.picked.top!.newer, mix.look!.paper]).toEqual(['ada-top', 'ada-top-2', 'ada-look paper']);
  expect(buildAppMix([...changes, pick('ada-top-2')]).picked.top).toEqual({ designer: 'ada', version: 'ada-top-2', newer: null });
});

test('a part that was put back stays gone until it’s picked again', () => {
  const changes = [...TEAM, pick('ada-top'), pick('bo-top'), remove('top')];
  expect(buildAppMix(changes).parts).toEqual({});
  expect(buildAppMix([...changes, pick('ada-top')]).parts).toEqual({ top: 'ada-top' });
});

test('a switch says which parts moved and which left', () => {
  const changes = [...TEAM, pick('ada-top'), pick('bo-top'), pick('bo-todo')];
  const say = (before: AppMix, after: AppMix) => describeAppSwitch(before, after, BLUEPRINT, name => name);
  const all = buildAppMix(changes), noBo = buildAppMix(changes, without('bo'));
  expect(say(all, noBo)).toBe('Today is ada’s now. To do left your app.');
  expect(say(all, all)).toBe('Nothing in your app changed.');
});

test('only real versions, one of each thing, can be picked', () => {
  const stored = [...TEAM, part('ada', 'top', 'ada-top-2'), pick('ada-top')];
  const read = (raw: unknown) => readAppPick(BLUEPRINT, raw, ref => stored.find(change => change.ref === ref) ?? null);
  expect(read({ type: 'pick', versions: ['ada-top', 'bo-todo', 'ada-look'], author: 'eve' })).toEqual({ ok: true, value: { type: 'pick', versions: ['ada-top', 'bo-todo', 'ada-look'] } });
  expect(read({ type: 'wear', what: 'shell', version: 'bo-shell', seq: 9 })).toEqual({ ok: true, value: { type: 'wear', what: 'shell', version: 'bo-shell' } });
  expect(read({ type: 'remove', part: 'top' }).ok).toBe(true);
  const bad = [
    null, {}, { type: 'pick' }, { type: 'pick', versions: [] }, { type: 'pick', versions: ['nothing'] }, { type: 'pick', versions: [7] }, { type: 'pick', versions: ['ada-top', 'ada-top'] },
    { type: 'pick', versions: ['ada-top', 'ada-top-2'] }, { type: 'pick', versions: ['ada-top', 'bo-top'] }, { type: 'pick', versions: [stored.at(-1)!.ref] },
    { type: 'wear', what: 'colors', version: 'ada-shell' }, { type: 'wear', what: 'shell', version: 'ada-look' }, { type: 'wear', what: 'words', version: 'ada-look' },
    { type: 'remove', part: 'nowhere' }, { type: 'part', part: 'top', html: 'mine' }, { type: 'look', look: LOOK },
  ];
  for (const raw of bad) expect(read(raw).ok, JSON.stringify(raw)).toBe(false);
});

/** A small repeatable random number generator (mulberry32). To replay a failure: SEED=123 npm test */
const firstSeed = Number(process.env.SEED ?? Math.floor(Math.random() * 1e9));
function randomFrom(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
  return <T>(items: readonly T[]) => items[Math.floor(next() * items.length)]!;
}

test(`400 random apps keep every rule (seed ${firstSeed})`, () => {
  const names = ['ada', 'bo', 'cleo'], ids = ['a', 'b', 'c', 'd'];
  for (let seed = firstSeed; seed < firstSeed + 400; seed++) {
    const one = randomFrom(seed), changes: AppChange[] = [];
    for (let i = 0; i < 60; i++) {
      const name = one(names), id = one(ids), made = changes.filter(({ type }) => type === 'look' || type === 'shell' || type === 'part');
      const kind = made.length < 5 ? one(['look', 'shell', 'part'] as const) : one(['look', 'shell', 'part', 'part', 'pick', 'pick', 'pick', 'wear', 'remove'] as const);
      if (kind === 'look') changes.push(look(name, `v${i}`));
      else if (kind === 'shell') changes.push(shell(name, `v${i}`));
      else if (kind === 'part') changes.push(part(name, id, `v${i}`));
      else if (kind === 'pick') changes.push(pick(one(made).ref));
      else if (kind === 'wear') { const source = one(made); if (source.type !== 'part') changes.push(wear(source.type === 'shell' ? 'shell' : one(['colors', 'type'] as const), source.ref)); }
      else changes.push(remove(id));
    }
    const off = one(names), frozen = structuredClone(changes), where = `SEED=${seed}`;
    const mix = buildAppMix(changes, without(off));
    expect(changes, where).toEqual(frozen);
    expect(buildAppMix(changes, without(off)), where).toEqual(mix);
    for (const [id, { designer, version, newer }] of Object.entries(mix.picked)) {
      const source = changes.find(({ ref }) => ref === version)!;
      expect(source, where).toMatchObject({ type: 'part', part: id, author: designer, html: mix.parts[id] });
      expect(designer, where).not.toBe(off);
      if (newer) expect(changes.findIndex(({ ref }) => ref === newer), where).toBeGreaterThan(changes.indexOf(source));
    }
    expect(Object.values(mix.wornFrom), where).not.toContain(off);
    // Switching someone off is the same as if nothing of theirs had ever been picked.
    const theirs = new Set(changes.filter(({ author }) => author === off).map(({ ref }) => ref));
    const never = changes.filter(change => !(change.type === 'pick' && theirs.has(change.versions[0]!)) && !(change.type === 'wear' && theirs.has(change.version)));
    expect(buildAppMix(never), where).toEqual(mix);
    // A designer working on never changes the app.
    const { picked: _before, ...before } = mix, { picked: _after, ...after } = buildAppMix([...changes, look('ada', 'late-look'), part('bo', 'a', 'late-part')], without(off));
    expect(after, where).toEqual(before);
  }
});

test('using one version moves the others, and never echoes to the one being used', () => {
  const use = new SharedUse();
  const frame = (isReady = true) => { const got: string[] = []; return { got, setState: (state: string) => void got.push(state), setTyped: (part: string, fields: Record<string, string>) => void got.push(`${part} ${JSON.stringify(fields)}`), reset: () => { if (isReady) got.push('reset'); return isReady; } }; };
  const sleeping = frame(false), one = frame(), two = frame(), late = frame();
  for (const each of [sleeping, one, two]) use.add(each);
  use.heard(one, 's1');
  use.heard(one, 's2');
  expect([one.got, two.got]).toEqual([[], ['s1', 's2']]);
  use.add(late);
  expect(late.got).toEqual(['s2']);
  use.remove(two);
  use.startOver();
  expect([sleeping.got.at(-1), one.got, two.got.length, late.got]).toEqual(['s2', ['reset'], 2, ['s2']]);
});

test('half-typed words follow to every version, including one that arrives late, until they’re sent or it starts over', () => {
  const use = new SharedUse();
  const frame = () => { const got: unknown[] = []; return { got, setState: () => {}, setTyped: (part: string, fields: object) => void got.push([part, fields]), reset: () => true }; };
  const one = frame(), two = frame(), late = frame();
  use.add(one); use.add(two);
  use.heardTyping(one, 'add', { name: 'Cof' });
  use.add(late);
  expect([one.got, two.got, late.got]).toEqual([[], [['add', { name: 'Cof' }]], [['add', { name: 'Cof' }]]]);
  use.startOver();
  expect(one.got).toEqual([['add', {}]]);
  expect(readFromFrame({ type: 'typed', part: 'add', fields: { name: 'x'.repeat(9_000), bad: 7 }, extra: 1 })).toEqual({ type: 'typed', part: 'add', fields: { name: 'x'.repeat(4_000) } });
  expect(readFromFrame({ type: 'typed', part: 'add', fields: 'name' })).toBeNull();
  expect(readFromFrame({ type: 'typed', part: 'p'.repeat(25), fields: {} })).toBeNull();
});

test('places from a frame are checked like everything else it says', () => {
  const place = { part: 'top', x: 1, y: 2, width: 3, height: 4 };
  expect(readFromFrame({ type: 'places', places: [{ ...place, extra: 1 }, { ...place, x: -1 }, { ...place, width: Infinity }, { ...place, part: 7 }, null] })).toEqual({ type: 'places', places: [place] });
  expect(readFromFrame({ type: 'places', places: 'top' })).toBeNull();
  expect(readFromFrame({ type: 'places', places: Array(500).fill(place) })).toMatchObject({ places: { length: 8 } });
});
