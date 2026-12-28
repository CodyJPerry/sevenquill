import { expect, test } from 'vitest';
import { buildPage } from '../../src/shared/build-page';
import type { ChangeDraft, UnsentChange } from '../../src/shared/changes';
import { findCovers, versionUnder } from '../../src/shared/covering';

const by = (author: string, ref: string, draft: ChangeDraft): UnsentChange => ({ ...draft, ref, author });
const title = (value: string): ChangeDraft => ({ type: 'set', section: 'header', field: 'title', value });
const covers = (changes: UnsentChange[], arrived: string[], isOn = (_: UnsentChange) => true) => {
  const { mine, theirs } = findCovers(changes, new Set(arrived), 'me', isOn);
  const short = (list: typeof mine) => list.map(({ over, under, field }) => `${over} over ${under.ref} (${field})`);
  return { mine: short(mine), theirs: short(theirs) };
};

test('someone writes over my line', () => {
  expect(covers([by('me', 'a', title('A')), by('ben', 'b', title('B'))], ['b'])).toEqual({ mine: ['ben over a (title)'], theirs: [] });
});

test('only my newest version is mentioned', () => {
  expect(covers([by('me', 'a1', title('A')), by('me', 'a2', title('AA')), by('ben', 'b', title('B'))], ['b']).mine).toEqual(['ben over a2 (title)']);
});

test('nothing is said when my words were already covered', () => {
  expect(covers([by('me', 'a', title('A')), by('ben', 'b', title('B')), by('cy', 'c', title('C'))], ['c'])).toEqual({ mine: [], theirs: [] });
});

test('nothing is said when I have their layer switched off', () => {
  expect(covers([by('me', 'a', title('A')), by('ben', 'b', title('B'))], ['b'], change => change.author !== 'ben')).toEqual({ mine: [], theirs: [] });
});

test('an edit that lands under my unsent one is mine over theirs', () => {
  expect(covers([by('ben', 'b', title('B')), by('me', 'a', title('A'))], ['b'])).toEqual({ mine: [], theirs: ['me over b (title)'] });
});

test('someone removes a section I wrote in', () => {
  expect(covers([by('me', 'a', { type: 'set', section: 'quote', field: 'by', value: 'Me' }), by('ben', 'b', { type: 'remove', section: 'quote' })], ['b']).mine).toEqual(['ben over a (null)']);
});

test('several lines covered at once are each listed', () => {
  const mine = [by('me', 'a', title('A')), by('me', 'q', { type: 'set', section: 'quote', field: 'by', value: 'Me' })];
  const theirs = [by('ben', 'b', title('B')), by('ben', 'c', { type: 'set', section: 'quote', field: 'by', value: 'Ben' })];
  expect(covers([...mine, ...theirs], ['b', 'c']).mine).toHaveLength(2);
});

test('the version underneath is the newest one still switched on', () => {
  const changes = [by('me', 'a', title('A')), by('ben', 'b', title('B')), by('cy', 'c', title('C'))];
  const under = (isOn = (_: UnsentChange) => true) => versionUnder(changes, buildPage(changes, isOn), 'header', 'title')?.ref;
  expect(under()).toBe('b');
  expect(under(change => change.ref !== 'b')).toBe('a');
});
