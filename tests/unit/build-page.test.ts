import { describe, expect, test } from 'vitest';
import { aboveSpotBelow, buildPage } from '../../src/shared/build-page';
import type { ChangeDraft } from '../../src/shared/changes';
import { ORIGINAL } from '../../src/shared/page';
import { ALL_ON, flipAuthor, flipChange, isSwitchedOn } from '../../src/shared/switches';

const by = (author: string, ref: string, draft: ChangeDraft) => ({ ...draft, author, ref });
const setTitle = (value: string): ChangeDraft => ({ type: 'set', section: 'header', field: 'title', value });
const addNote = (section: string, above: string[]): ChangeDraft => ({ type: 'add', section, text: { title: 'A', body: 'B' }, above });
const originalOrder = ['header', 'stalls', 'quote', 'details'];
const showing = { kind: 'showing' };

type Changes = ReturnType<typeof by>[];
const hiding = (changes: Changes, ...authors: string[]) => buildPage(changes, change => !authors.includes(change.author));
const without = (changes: Changes, ...refs: string[]) => buildPage(changes, change => !refs.includes(change.ref));

describe('the two prototype bugs', () => {
  test('a section added below a hidden one stays near its spot, not at the bottom', () => {
    const changes = [by('ana', 'a', addNote('anas-note', ['header'])), by('ben', 'b', addNote('bens-note', ['anas-note', 'header']))];
    expect(buildPage(changes).order).toEqual(['header', 'anas-note', 'bens-note', 'stalls', 'quote', 'details']);
    expect(hiding(changes, 'ana').order).toEqual(['header', 'bens-note', 'stalls', 'quote', 'details']);
  });

  test('moving a section next to a hidden one still works', () => {
    const changes = [by('ana', 'a', addNote('anas-note', ['header'])), by('ben', 'b', { type: 'move', section: 'details', above: ['anas-note', 'header'] })];
    const page = hiding(changes, 'ana');
    expect(page.order).toEqual(['header', 'details', 'stalls', 'quote']);
    expect(page.statuses.get('b')).toEqual(showing);
  });
});

describe('covered', () => {
  const changes = [by('ana', 'first', setTitle('One')), by('ben', 'second', setTitle('Two')), by('cy', 'third', setTitle('Three'))];

  test('every earlier edit names the one that shows', () => {
    const { statuses, sections } = buildPage(changes);
    expect(sections.header!.fields.title).toBe('Three');
    expect(Object.fromEntries(statuses)).toEqual({ first: { kind: 'covered', by: 'third' }, second: { kind: 'covered', by: 'third' }, third: showing });
  });

  test('switching the top edit off brings back the next one down', () => {
    const { statuses, sections } = without(changes, 'third');
    expect(sections.header!.fields.title).toBe('Two');
    expect(Object.fromEntries(statuses)).toEqual({ first: { kind: 'covered', by: 'second' }, second: showing });
  });

  test('an earlier move is covered by a later one', () => {
    const moves = [by('ana', 'up', { type: 'move', section: 'details', above: ['header'] }), by('ben', 'down', { type: 'move', section: 'details', above: ['quote', 'stalls', 'header'] })];
    expect(buildPage(moves).statuses.get('up')).toEqual({ kind: 'covered', by: 'down' });
    expect(buildPage(moves).order).toEqual(originalOrder);
    expect(without(moves, 'down').order).toEqual(['header', 'details', 'stalls', 'quote']);
  });

  test('the scene follows the same rule as text', () => {
    const scenes = ['night', 'day'].map((value, i) => by('ana', `scene${i}`, { type: 'set', section: 'header', field: 'scene', value }));
    expect(buildPage(scenes).statuses.get('scene0')).toEqual({ kind: 'covered', by: 'scene1' });
  });
});

describe('removed sections', () => {
  const changes = [
    by('ana', 'edit', { type: 'set', section: 'quote', field: 'by', value: 'Sam' }),
    by('ben', 'removal', { type: 'remove', section: 'quote' }),
    by('cy', 'late-edit', { type: 'set', section: 'quote', field: 'by', value: 'Cy' }),
    by('cy', 'late-removal', { type: 'remove', section: 'quote' }),
  ];

  test('earlier changes are covered by the removal, and later ones wait for it', () => {
    const { order, statuses } = buildPage(changes);
    expect(order).not.toContain('quote');
    expect(Object.fromEntries(statuses)).toEqual({
      edit: { kind: 'covered', by: 'removal' },
      removal: showing,
      'late-edit': { kind: 'waiting', for: 'removal' },
      'late-removal': { kind: 'waiting', for: 'removal' },
    });
  });

  test('switching the first removal off lets the second take over', () => {
    const { order, statuses } = without(changes, 'removal');
    expect(order).not.toContain('quote');
    expect(statuses.get('late-removal')).toEqual(showing);
    expect(statuses.get('late-edit')).toEqual({ kind: 'covered', by: 'late-removal' });
  });

  test('with no removal on, the section and its edits come back', () => {
    const { sections } = without(changes, 'removal', 'late-removal');
    expect(sections.quote!.fields.by).toBe('Cy');
  });
});

describe('each kind of change, with each other layer hidden', () => {
  // Ana adds a note, Ben changes it in every way, and Cy does the same things to an original section.
  const note = 'anas-note';
  const above = ['stalls', 'header'];
  const base = [by('ana', 'ana-add', addNote(note, ['header'])), by('cy', 'cy-edit', { type: 'set', section: 'stalls', field: 'title', value: 'Cy' })];
  const kinds: [string, ChangeDraft, ChangeDraft][] = [
    ['edit', { type: 'set', section: note, field: 'title', value: 'Ben' }, { type: 'set', section: 'details', field: 'title', value: 'Ben' }],
    ['add', addNote('bens-note', [note, 'header']), addNote('bens-note', above)],
    ['move', { type: 'move', section: note, above }, { type: 'move', section: 'details', above }],
    ['remove', { type: 'remove', section: note }, { type: 'remove', section: 'details' }],
  ];

  test.each(kinds)('%s that involves the hidden person’s section', (kind, onNote) => {
    const changes = [...base, by('ben', 'ben', onNote)];
    expect(buildPage(changes).statuses.get('ben')).toEqual(showing);
    expect(hiding(changes, 'cy').statuses.get('ben')).toEqual(showing);
    // An added section stands on its own. The others need Ana's note, and say so.
    const expected = kind === 'add' ? showing : { kind: 'waiting', for: 'ana-add' };
    for (const hidden of [['ana'], ['ana', 'cy']]) expect(hiding(changes, ...hidden).statuses.get('ben')).toEqual(expected);
  });

  test.each(kinds)('%s that involves only original sections', (_kind, _onNote, onOriginal) => {
    const changes = [...base, by('ben', 'ben', onOriginal)];
    for (const hidden of [[], ['ana'], ['cy'], ['ana', 'cy']]) expect(hiding(changes, ...hidden).statuses.get('ben')).toEqual(showing);
  });
});

test('nothing is modified, and with every layer off the original page is back', () => {
  const changes = [by('ana', 'a', setTitle('One')), by('ben', 'b', { type: 'remove', section: 'quote' })];
  const before = structuredClone({ ORIGINAL, changes });
  buildPage(changes);
  expect({ ORIGINAL, changes }).toEqual(before);
  const page = hiding(changes, 'ana', 'ben');
  expect(page.order).toEqual(originalOrder);
  expect(page.statuses.size).toBe(0);
});

test('lists the sections above a spot, nearest first', () => {
  expect(aboveSpotBelow(originalOrder, 'quote')).toEqual(['quote', 'stalls', 'header']);
});

test('a change keeps its own switch while its author’s layer is off', () => {
  const change = { ref: 'x', author: 'ana' };
  const changeOff = flipChange(ALL_ON, 'x');
  const bothOff = flipAuthor(changeOff, 'ana');
  expect(isSwitchedOn(ALL_ON)(change)).toBe(true);
  expect(isSwitchedOn(bothOff)({ ref: 'y', author: 'ana' })).toBe(false);
  expect(isSwitchedOn(flipAuthor(bothOff, 'ana'))(change)).toBe(false);
  expect(flipChange(flipAuthor(bothOff, 'ana'), 'x')).toEqual(ALL_ON);
});
