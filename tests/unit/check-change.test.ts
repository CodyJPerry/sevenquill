import { expect, test } from 'vitest';
import { checkDraft, checkName, originalKinds } from '../../src/shared/check-change';
import { lineLength } from '../../src/shared/limits';
import { ORIGINAL } from '../../src/shared/page';

const kinds = originalKinds();
const check = (raw: unknown) => checkDraft(raw, kinds);
const setTitle = (value: unknown) => ({ type: 'set', section: 'header', field: 'title', value });
const note = { type: 'add', section: 'new-note-1', text: { title: 'A', body: 'B' }, above: ['header'] };

test('drops anything a browser is not allowed to set', () => {
  const claimed = { ...setTitle('Hi'), author: 'sam', seq: 1, at: 5, ref: 'x' };
  expect(check(claimed)).toEqual({ ok: true, value: setTitle('Hi') });
});

test('keeps text plain, on one line and within the limit', () => {
  expect(check(setTitle('  One\n\ttwo  '))).toEqual({ ok: true, value: setTitle('One two') });
  expect(check(setTitle('<b>x</b>'))).toEqual({ ok: true, value: setTitle('<b>x</b>') });
  expect(check(setTitle('   ')).ok).toBe(false);
  expect(check(setTitle(7)).ok).toBe(false);
});

test('every line has its own limit, and the original page fits it', () => {
  for (const { id, kind, fields } of ORIGINAL) {
    for (const [field, original] of Object.entries(fields)) {
      if (field === 'scene') continue;
      const limit = lineLength(kind, field);
      const set = (value: string) => check({ type: 'set', section: id, field, value }).ok;
      expect(set(original)).toBe(true);
      expect(set('x'.repeat(limit))).toBe(true);
      expect(set('x'.repeat(limit + 1))).toBe(false);
    }
  }
  expect(check({ ...note, text: { title: 'x'.repeat(41), body: 'B' } }).ok).toBe(false);
  expect(check({ ...note, text: { title: 'A', body: 'x'.repeat(65) } }).ok).toBe(false);
});

test('names are 1 to 24 characters', () => {
  expect(checkName(' Sam ')).toEqual({ ok: true, value: 'Sam' });
  expect(checkName('x'.repeat(25)).ok).toBe(false);
  expect(checkName('').ok).toBe(false);
});

test.each([
  ['nothing', null],
  ['an unknown type', { type: 'erase', section: 'quote' }],
  ['an unknown section', { type: 'remove', section: 'nope' }],
  ['an unknown line', { type: 'set', section: 'header', field: 'constructor', value: 'x' }],
  ['a scene other than day or night', { type: 'set', section: 'header', field: 'scene', value: 'dusk' }],
  ['removing the header', { type: 'remove', section: 'header' }],
  ['moving the header', { type: 'move', section: 'header', above: ['header'] }],
  ['adding a section that exists', { ...note, section: 'quote' }],
  ['a spot that does not end with the header', { ...note, above: ['stalls'] }],
  ['a spot with an unknown section', { ...note, above: ['nope', 'header'] }],
  ['a spot listed twice', { ...note, above: ['header', 'header'] }],
  ['placing a section below itself', { type: 'move', section: 'quote', above: ['quote', 'header'] }],
])('refuses %s', (_what, raw) => {
  expect(check(raw).ok).toBe(false);
});

test('accepts add, move and remove', () => {
  for (const raw of [note, { type: 'move', section: 'details', above: ['header'] }, { type: 'remove', section: 'quote' }]) {
    expect(check(raw)).toEqual({ ok: true, value: raw });
  }
});
