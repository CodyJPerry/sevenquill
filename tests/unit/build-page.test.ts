import { expect, test } from 'vitest';
import { aboveSpotBelow, buildPage } from '../../src/shared/build-page';
import type { ChangeDraft } from '../../src/shared/changes';
import { ORIGINAL } from '../../src/shared/page';

const by = (author: string, draft: ChangeDraft) => ({ ...draft, author });
const text = { title: 'A', body: 'B' };
const originalOrder = ['header', 'stalls', 'quote', 'details'];

const changes = [
  by('sam', { type: 'set', section: 'header', field: 'title', value: 'S' }),
  by('sam', { type: 'add', section: 'sams-note', text, above: ['header'] }),
  by('claude', { type: 'set', section: 'header', field: 'title', value: 'C' }),
  by('claude', { type: 'set', section: 'sams-note', field: 'title', value: 'A2' }),
  by('claude', { type: 'move', section: 'details', above: ['sams-note', 'header'] }),
  by('claude', { type: 'remove', section: 'quote' }),
];
const without = (author: string) => buildPage(changes, change => change.author !== author);

test('applies every change in order, and the latest edit to a line shows', () => {
  const page = buildPage(changes);
  expect(page.order).toEqual(['header', 'sams-note', 'details', 'stalls']);
  expect(page.sections.header!.fields.title).toBe('C');
  expect(page.writtenBy['header.title']).toBe('claude');
});

test('taking out a layer brings back what was underneath', () => {
  const page = without('claude');
  expect(page.sections.header!.fields.title).toBe('S');
  expect(page.sections['sams-note']!.fields.title).toBe('A');
  expect(page.order).toEqual(['header', 'sams-note', 'stalls', 'quote', 'details']);
});

test('changes to a missing section do nothing, and a move falls back to the next section above', () => {
  const page = without('sam');
  expect(page.sections['sams-note']).toBeUndefined();
  expect(page.order).toEqual(['header', 'details', 'stalls']);
});

test('prototype bug: a note added under a hidden note stays near its spot', () => {
  const pair = [
    by('sam', { type: 'add', section: 'sams-note', text, above: ['header'] }),
    by('you', { type: 'add', section: 'your-note', text, above: ['sams-note', 'header'] }),
  ];
  expect(buildPage(pair, change => change.author === 'you').order).toEqual(['header', 'your-note', 'stalls', 'quote', 'details']);
});

test('the original and the changes are never modified', () => {
  const before = structuredClone({ ORIGINAL, changes });
  buildPage(changes);
  expect({ ORIGINAL, changes }).toEqual(before);
  expect(buildPage(changes, () => false).order).toEqual(originalOrder);
});

test('lists the sections above a spot, nearest first', () => {
  expect(aboveSpotBelow(originalOrder, 'quote')).toEqual(['quote', 'stalls', 'header']);
});
