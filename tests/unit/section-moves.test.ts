import { expect, test } from 'vitest';
import { buildPage } from '../../src/shared/build-page';
import type { UnsentChange } from '../../src/shared/changes';
import { clip, toOneLine } from '../../src/shared/fit-text';
import { spotOneDown, spotOneUp } from '../../src/shared/section-moves';

const { order } = buildPage([]);
const move = (section: string, above: string[]) => buildPage([{ type: 'move', section, above, ref: 'r', author: 'a' } as UnsentChange]).order;

test('up and down move a section exactly one place', () => {
  expect(order).toEqual(['header', 'stalls', 'quote', 'details']);
  expect(move('quote', spotOneUp(order, 'quote')!)).toEqual(['header', 'quote', 'stalls', 'details']);
  expect(move('stalls', spotOneDown(order, 'stalls')!)).toEqual(['header', 'quote', 'stalls', 'details']);
  expect(move('quote', spotOneDown(order, 'quote')!)).toEqual(['header', 'stalls', 'details', 'quote']);
});

test('nothing moves past the header or the end', () => {
  expect(spotOneUp(order, 'stalls')).toBeNull();
  expect(spotOneDown(order, 'details')).toBeNull();
  expect(spotOneUp(order, 'header')).toBeNull();
  expect(spotOneDown(order, 'header')).toBeNull();
});

test('text is cut to one line that fits, without splitting an emoji', () => {
  expect(toOneLine('One\r\n\ttwo\u00a0 three')).toBe('One two three');
  expect(clip('abcdef', 4)).toBe('abcd');
  expect(clip('abc🔥', 4)).toBe('abc');
  expect(clip('abc', -2)).toBe('abc'.slice(0, 0));
});
