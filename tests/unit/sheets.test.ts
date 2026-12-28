import { expect, test } from 'vitest';
import { spreadTags } from '../../src/client/stack/pose';
import { contentOf, groupPeople, peopleOn, sheetsOf } from '../../src/client/stack/sheets';
import { LONGEST_REPLAY_MS, stepLength, ticksFor } from '../../src/client/use-history';
import { buildPage } from '../../src/shared/build-page';
import type { Author, ChangeDraft, UnsentChange } from '../../src/shared/changes';
import { linesShowing, sortForPublishing } from '../../src/shared/outcome';

const people = (amount: number): Author[] => Array.from({ length: amount }, (_, pigment) => ({ id: `p${pigment}`, name: `P${pigment}`, pigment, role: 'person' }));
const by = (author: string, ref: string, draft: ChangeDraft): UnsentChange => ({ ...draft, ref, author });
const title = (value: string): ChangeDraft => ({ type: 'set', section: 'header', field: 'title', value });

test('up to six people keep a sheet each, with mine on top', () => {
  expect(sheetsOf(groupPeople(people(3), [], 'p0'), false)).toEqual(['original', 'p1', 'p2', 'p0']);
  expect(sheetsOf(groupPeople(people(6), [], 'p5'), false)).toHaveLength(7);
});

test('past six, the most recent writers keep a sheet and the rest share one', () => {
  const changes = ['p3', 'p9', 'p4', 'p5', 'p6'].map((author, i) => by(author, `c${i}`, title(`${i}`)));
  const groups = groupPeople(people(12), changes, 'p11');
  expect([...groups.own].sort()).toEqual(['p11', 'p3', 'p4', 'p5', 'p6', 'p9']);
  for (const isOpen of [false, true]) {
    const sheets = sheetsOf(groups, isOpen);
    expect(sheets).toHaveLength(8);
    expect(sheets.flatMap(sheet => peopleOn(sheet, groups, isOpen)).sort()).toEqual(people(12).map(({ id }) => id).sort());
  }
});

test('a sheet shows the version that counts, not just the latest one written', () => {
  const changes = [by('a', '1', title('First')), by('a', '2', title('Second'))];
  const page = buildPage(changes, change => change.ref !== '2');
  expect(contentOf(['a'], changes, page, linesShowing(changes, page)).lines.get('header.title')?.ref).toBe('1');
});

test('publishing sorts every change into showing, covered or held back', () => {
  const changes = [by('a', '1', title('A')), by('b', '2', title('B')), by('c', '3', { type: 'remove', section: 'quote' }), by('a', '4', { type: 'set', section: 'quote', field: 'by', value: 'Late' }), by('d', '5', title('Off'))];
  const { showing, covered, held } = sortForPublishing(changes, buildPage(changes, change => change.author !== 'd'));
  expect([showing, covered, held].map(list => list.map(({ ref }) => ref).join())).toEqual(['2,3', '1', '4,5']);
});

test('name tags keep a finger’s width apart and stay on the stage', () => {
  for (const wanted of [[5, 6, 7, 8], [900, 901, 902], [-50, -40], [100, 300, 310]]) {
    const tops = spreadTags(wanted, 500);
    tops.forEach((top, i) => {
      expect(top).toBeGreaterThanOrEqual(2);
      expect(top).toBeLessThanOrEqual(450);
      if (i) expect(top - tops[i - 1]!).toBeGreaterThanOrEqual(48);
    });
  }
});

test('history marks group instead of merging, and end at the last change', () => {
  const changes = Array.from({ length: 500 }, (_, i) => ({ author: i % 3 ? 'a' : 'b' }));
  const ticks = ticksFor(changes, 48);
  expect(ticks).toHaveLength(48);
  expect(ticks.at(-1)).toEqual({ at: 500, author: 'a' });
  expect(ticksFor(changes.slice(0, 4), 48).map(({ at }) => at)).toEqual([1, 2, 3, 4]);
});

test('replay never takes longer than its limit', () => {
  for (const steps of [1, 26, 27, 500, 1000]) expect(steps * stepLength(steps)).toBeLessThanOrEqual(LONGEST_REPLAY_MS);
});
