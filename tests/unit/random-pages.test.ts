import { expect, test } from 'vitest';
import { aboveSpotBelow, buildPage, fieldKey, type Page } from '../../src/shared/build-page';
import type { ChangeDraft } from '../../src/shared/changes';
import { fieldsOf, HEADER_ID, ORIGINAL, type SectionKind } from '../../src/shared/page';

const PAGES = 400;
const CHANGES_PER_PAGE = 40;
const AUTHORS = ['ana', 'ben', 'cy', 'di'];
/** To replay a failure, run with the seed it printed: SEED=123 npm test */
const firstSeed = Number(process.env.SEED ?? Math.floor(Math.random() * 1e9));

type TestChange = ChangeDraft & { ref: string; author: string };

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

/** People edit what they can see, but may also touch sections that are gone, as happens after being offline. */
function randomChanges({ chance, pick }: ReturnType<typeof randomFrom>): TestChange[] {
  const kinds = new Map<string, SectionKind>(ORIGINAL.map(section => [section.id, section.kind]));
  const changes: TestChange[] = [];
  for (let i = 0; i < CHANGES_PER_PAGE; i++) {
    const hidden = chance(0.3) ? pick(AUTHORS) : null;
    const { order } = buildPage(changes, change => change.author !== hidden);
    const spotFor = (moving: string) => {
      const others = order.filter(id => id !== moving);
      return aboveSpotBelow(others, pick(others));
    };
    const section = pick([...kinds.keys()]);
    const movable = section === HEADER_ID ? 'quote' : section;
    const kind = pick(['set', 'set', 'set', 'add', 'move', 'move', 'remove'] as const);
    let draft: ChangeDraft;
    if (kind === 'set') draft = { type: 'set', section, field: pick(fieldsOf(kinds.get(section)!)), value: `text ${i}` };
    else if (kind === 'add') draft = { type: 'add', section: `note-${i}`, text: { title: `title ${i}`, body: `body ${i}` }, above: spotFor('') };
    else if (kind === 'move') draft = { type: 'move', section: movable, above: spotFor(movable) };
    else draft = { type: 'remove', section: movable };
    if (draft.type === 'add') kinds.set(draft.section, 'note');
    changes.push({ ...draft, author: pick(AUTHORS), ref: `change-${i}` });
  }
  return changes;
}

function checkPage(changes: TestChange[], isOn: (change: TestChange) => boolean, page: Page) {
  const on = changes.filter(isOn);
  const find = (ref: string | null) => changes.find(change => change.ref === ref)!;
  const positionOf = (ref: string) => changes.findIndex(change => change.ref === ref);
  const isShowing = (ref: string) => page.statuses.get(ref)?.kind === 'showing';

  // Exactly one status for every switched-on change, and none for the rest.
  expect([...page.statuses.keys()].sort()).toEqual(on.map(change => change.ref).sort());

  for (const change of on) {
    const status = page.statuses.get(change.ref)!;
    const onPage = page.order.includes(change.section);
    if (status.kind === 'showing') {
      expect(onPage).toBe(change.type !== 'remove');
      if (change.type === 'set') expect(page.sections[change.section]!.fields[change.field]).toBe(change.value);
    }
    if (status.kind === 'covered') {
      const cover = find(status.by);
      expect(isOn(cover) && isShowing(cover.ref)).toBe(true);
      expect(cover.section).toBe(change.section);
      expect(positionOf(cover.ref)).toBeGreaterThan(positionOf(change.ref));
      if (cover.type !== 'remove') expect(cover.type).toBe(change.type);
      if (cover.type === 'set') expect(cover).toMatchObject({ field: (change as { field?: string }).field });
    }
    if (status.kind === 'waiting') {
      const cause = find(status.for);
      expect(onPage).toBe(false);
      expect(cause.section).toBe(change.section);
      expect(positionOf(cause.ref)).toBeLessThan(positionOf(change.ref));
      expect(cause.type === 'add' ? !isOn(cause) : cause.type === 'remove' && isShowing(cause.ref)).toBe(true);
      // The reason has to be useful: acting on it must stop this change waiting for that cause.
      const fixed = buildPage(changes, other => (other === cause ? !isOn(cause) : isOn(other)));
      expect(fixed.statuses.get(change.ref)).not.toEqual(status);
    }
  }

  // All text on the page is accounted for by a showing change or the original.
  for (const { id, fields } of Object.values(page.sections)) {
    for (const [field, value] of Object.entries(fields)) {
      const author = page.writtenBy[fieldKey(id, field)];
      const source = on.findLast(change => isShowing(change.ref) && change.section === id && ((change.type === 'set' && change.field === field) || change.type === 'add'));
      expect(author).toBe(source?.author);
      if (!source) expect(ORIGINAL.find(section => section.id === id)!.fields[field]).toBe(value);
    }
  }
  expect(page.order[0]).toBe(HEADER_ID);
  expect(new Set(page.order).size).toBe(page.order.length);
  expect(Object.keys(page.sections).sort()).toEqual([...page.order].sort());
}

/** Right after a section is placed, it must sit directly below the nearest section above it that's on the page. */
function checkPlacement(changes: TestChange[], isOn: (change: TestChange) => boolean) {
  changes.forEach((change, i) => {
    if ((change.type !== 'add' && change.type !== 'move') || !isOn(change)) return;
    const { order, statuses } = buildPage(changes.slice(0, i + 1), isOn);
    if (statuses.get(change.ref)!.kind !== 'showing') return;
    expect(order[order.indexOf(change.section) - 1]).toBe(change.above.find(id => order.includes(id)));
  });
}

test(`${PAGES} random pages with random switches`, () => {
  const seen = { showing: 0, covered: 0, waiting: 0 };
  for (let seed = firstSeed; seed < firstSeed + PAGES; seed++) {
    try {
      const random = randomFrom(seed);
      const changes = randomChanges(random);
      const authorsOff = AUTHORS.filter(() => random.chance(0.25));
      const changesOff = new Set(changes.filter(() => random.chance(0.15)).map(change => change.ref));
      const isOn = (change: TestChange) => !authorsOff.includes(change.author) && !changesOff.has(change.ref);

      const page = buildPage(changes, isOn);
      checkPage(changes, isOn, page);
      checkPlacement(changes, isOn);
      for (const { kind } of page.statuses.values()) seen[kind]++;

      // Same changes and switches, same page. Also after switching each layer off and on again.
      expect(buildPage(structuredClone(changes), isOn)).toEqual(page);
      for (const author of AUTHORS) {
        buildPage(changes, change => isOn(change) && change.author !== author);
        expect(buildPage(changes, isOn)).toEqual(page);
      }

      // What publishing will save: showing and covered changes alone give the same page.
      const kept = buildPage(changes.filter(change => ['showing', 'covered'].includes(page.statuses.get(change.ref)?.kind ?? '')));
      expect({ ...kept, statuses: null }).toEqual({ ...page, statuses: null });
    } catch (error) {
      throw new Error(`Failed with SEED=${seed}`, { cause: error });
    }
  }
  // Guards against a generator that quietly stops producing the interesting cases.
  for (const count of Object.values(seen)) expect(count).toBeGreaterThan(PAGES);
});
