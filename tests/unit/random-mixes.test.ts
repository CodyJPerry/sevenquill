import { expect, test } from 'vitest';
import { buildMix } from '../../src/shared/mix/build-mix';
import type { BlockKind, MixDraft, UnsentMixChange } from '../../src/shared/mix/changes';

const PAGES = 400;
const CHANGES_PER_PAGE = 60;
const AGENTS = ['juno', 'wren', 'otto'];
const PEOPLE = ['ana', 'ben'];
const KINDS: BlockKind[] = ['header', 'features', 'story', 'steps', 'prices', 'contact'];
const FIELDS = ['title', 'body'];
/** To replay a failure, run with the seed it printed: SEED=123 npm test */
const firstSeed = Number(process.env.SEED ?? Math.floor(Math.random() * 1e9));

/** A small repeatable random number generator (mulberry32). */
function randomFrom(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
  return { chance: (odds: number) => next() < odds, pick: <T>(items: readonly T[]) => items[Math.floor(next() * items.length)]! };
}
type Random = ReturnType<typeof randomFrom>;

/** People may act on what's gone or swapped out, as happens after being offline. */
function randomChanges({ pick }: Random): UnsentMixChange[] {
  const changes: UnsentMixChange[] = AGENTS.map(agent => ({ type: 'look', look: { palette: agent, type: agent, shape: agent, art: agent }, ref: `look-${agent}`, author: agent }));
  for (let i = 0; i < CHANGES_PER_PAGE; i++) {
    const made = changes.filter(change => change.type === 'block');
    const everPicked = changes.flatMap(change => (change.type === 'pick' ? [change.version] : []));
    const looks = changes.filter(change => change.type === 'look');
    const type = made.length < 4 ? 'block' : pick(['block', 'block', 'look', 'pick', 'pick', 'pick', 'pick-look', 'set', 'set', 'set', 'move', 'remove'] as const);
    const kind = pick(KINDS), movable = kind === 'header' ? 'story' : kind;
    const above = () => { const start = pick(KINDS); return KINDS.slice(0, KINDS.indexOf(start) + 1).reverse(); };
    let draft: MixDraft;
    // Few different words, so versions often share a line.
    if (type === 'block') draft = { type, kind, layout: pick(['wide', 'tall']), words: { title: pick(['A', 'B']), body: pick(['C', 'D']) } };
    else if (type === 'look') draft = { type, look: { palette: `p${i}`, type: `t${i}`, shape: `s${i}`, art: `a${i}` } };
    else if (type === 'pick') draft = { type, version: pick(made).ref, above: above() };
    else if (type === 'pick-look') draft = { type, part: pick(['colors', 'type'] as const), version: pick(looks).ref };
    else if (type === 'set') draft = { type, version: pick(everPicked.length ? everPicked : [made[0]!.ref]), field: pick(FIELDS), value: `edit ${i}` };
    else if (type === 'move') draft = { type, kind: movable, above: above().filter(other => other !== movable) };
    else draft = { type, kind };
    changes.push({ ...draft, ref: `change-${i}`, author: pick(type === 'block' || type === 'look' ? AGENTS : PEOPLE) });
  }
  return changes;
}

function checkMix(changes: UnsentMixChange[], isOn: (change: UnsentMixChange) => boolean) {
  const mix = buildMix(changes, isOn);
  const on = changes.filter(isOn);
  const find = (ref: string) => changes.find(change => change.ref === ref)!;

  // Exactly one status for every switched-on change, and none for the rest.
  expect([...mix.statuses.keys()].sort()).toEqual(on.map(change => change.ref).sort());
  // The same input gives the same page, and reading it changes nothing.
  expect(buildMix(structuredClone(changes), isOn)).toEqual(mix);

  for (const change of on) {
    const status = mix.statuses.get(change.ref)!;
    if (status.kind === 'covered') expect(mix.statuses.get(status.by), `${change.ref} is covered by something you can see`).toEqual({ kind: 'showing' });
    if (status.kind === 'waiting' && status.for) {
      // Acting on the reason must change the reason.
      const flipped = buildMix(changes, other => (other.ref === status.for ? !isOn(other) : isOn(other)));
      expect(flipped.statuses.get(change.ref), `${change.ref} after flipping ${status.for}`).not.toEqual(status);
    }
  }

  // Every block is one an agent made, from a sheet that's on, once each, header first.
  const kinds = mix.blocks.map(block => block.kind);
  expect(new Set(kinds).size).toBe(kinds.length);
  expect(kinds.indexOf('header')).toBeLessThan(1);
  for (const block of mix.blocks) {
    const made = find(block.version);
    if (made.type !== 'block') throw new Error('A block came from something else.');
    expect(isOn(made)).toBe(true);
    expect([made.kind, made.author, made.layout]).toEqual([block.kind, block.agent, block.layout]);
    for (const field of FIELDS) if (!block.editedBy[field]) expect(block.words[field]).toBe(made.words[field]);
  }
  // A page has no look only if none of the picks that worked came with one.
  const cameWithLook = on.some((change, position) => {
    if (change.type !== 'pick' || mix.statuses.get(change.ref)!.kind === 'waiting') return false;
    return on.slice(0, position).some(earlier => earlier.type === 'look' && earlier.author === find(change.version).author);
  });
  const choseLook = on.some(change => change.type === 'pick-look' && mix.statuses.get(change.ref)!.kind === 'showing');
  expect(mix.look !== null).toBe(cameWithLook || choseLook);

  // Showing and covered changes alone make the same page, so that's all publishing needs.
  const kept = changes.filter(change => ['showing', 'covered'].includes(mix.statuses.get(change.ref)?.kind ?? ''));
  const rebuilt = buildMix(kept);
  expect([rebuilt.blocks, rebuilt.look]).toEqual([mix.blocks, mix.look]);
  return mix;
}

test(`${PAGES} random mixes keep every rule (seed ${firstSeed})`, () => {
  for (let seed = firstSeed; seed < firstSeed + PAGES; seed++) {
    const random = randomFrom(seed);
    const changes = randomChanges(random);
    try {
      const all = checkMix(changes, () => true);
      const off = new Set([...AGENTS, ...PEOPLE, ...changes.map(change => change.ref)].filter(() => random.chance(0.15)));
      checkMix(changes, change => !off.has(change.author) && !off.has(change.ref));
      // An agent working on never changes the page, only its own sheet.
      const later: UnsentMixChange = { type: 'block', kind: random.pick(KINDS), layout: 'wide', words: { title: 'Later', body: 'Later' }, ref: 'later', author: random.pick(AGENTS) };
      const page = (mix: typeof all) => [mix.look, mix.blocks.map(({ newer, ...block }) => block)];
      expect(page(buildMix([...changes, later]))).toEqual(page(all));
    } catch (error) {
      throw new Error(`Failed with SEED=${seed}`, { cause: error });
    }
  }
});
