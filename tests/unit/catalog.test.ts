import { describe, expect, test } from 'vitest';
import { CATALOG, checkAgentDraft, LOOKS } from '../../src/shared/mix/catalog';
import { ARTS } from '../../src/client/blocks/art';
import { PALETTES, SHAPES, TYPES } from '../../src/client/blocks/looks';
import { SAMPLES } from '../../src/client/blocks/samples';

const header = { type: 'block', kind: 'header', layout: 'cover', words: { name: 'Wobble Wheel', title: 'Get muddy', body: 'Try clay.', action: 'Book' } };
const prices = (items: Record<string, string>) => ({ type: 'block', kind: 'prices', layout: 'menu', words: { title: 'Prices', ...items } });
const item = (i: number) => ({ [`item${i}Title`]: `Item ${i}`, [`item${i}Price`]: '$5', [`item${i}Body`]: 'Good.' });

describe('what an agent may send', () => {
  test('every sample is allowed in every layout and comes back unchanged', () => {
    for (const sample of Object.values(SAMPLES)) for (const [kind, words] of Object.entries(sample)) for (const layout of CATALOG[kind as keyof typeof CATALOG].layouts) {
      const draft = { type: 'block', kind, layout, words };
      expect(checkAgentDraft(draft), `${kind} ${words.title ?? words.body}`).toEqual(draft);
    }
  });

  test('every look on the list can be drawn, and nothing else is on it', () => {
    expect(Object.keys(PALETTES)).toEqual([...LOOKS.palette]);
    expect(Object.keys(TYPES)).toEqual([...LOOKS.type]);
    expect(Object.keys(SHAPES)).toEqual([...LOOKS.shape]);
    expect(Object.keys(ARTS).sort()).toEqual([...LOOKS.art].sort());
  });

  test('a look must be complete and known, and extras are dropped', () => {
    const look = { palette: 'ember', type: 'loud', shape: 'soft', art: 'tiles' };
    expect(checkAgentDraft({ type: 'look', look: { ...look, css: 'body{}' }, author: 'me' })).toEqual({ type: 'look', look });
    expect(checkAgentDraft({ type: 'look', look: { ...look, palette: 'red;}' } })).toBeNull();
    expect(checkAgentDraft({ type: 'look', look: { ...look, art: undefined } })).toBeNull();
  });

  test('unknown blocks, layouts and inherited names are refused', () => {
    for (const change of [{ kind: 'script' }, { kind: 'constructor' }, { kind: '__proto__' }, { layout: 'sideways' }, { layout: 'toString' }, { words: null }, { words: [] }]) expect(checkAgentDraft({ ...header, ...change })).toBeNull();
    for (const raw of [null, 'block', [], 4, { type: 'pick' }, { type: 'set' }]) expect(checkAgentDraft(raw)).toBeNull();
  });

  test('missing, empty, long or non-text lines are refused', () => {
    for (const title of [undefined, '', '   ', 'x'.repeat(65), 7, { a: 1 }]) expect(checkAgentDraft({ ...header, words: { ...header.words, title } })).toBeNull();
  });

  test('extra lines are dropped and control characters become spaces', () => {
    expect(checkAgentDraft({ ...header, words: { ...header.words, title: ' Get\n\u0000muddy ', style: 'x' } })).toEqual(header);
  });

  test('a list needs enough complete items, stops at a gap and is capped', () => {
    expect(checkAgentDraft(prices(item(1)))).toBeNull();
    expect(checkAgentDraft(prices({ ...item(1), ...item(2), ...item(4) }))).toEqual(prices({ ...item(1), ...item(2) }));
    expect(checkAgentDraft(prices({ ...item(1), ...item(2), item3Title: 'Half' }))).toEqual(prices({ ...item(1), ...item(2) }));
    expect(checkAgentDraft(prices({ ...item(1), ...item(2), ...item(3), ...item(4), ...item(5) }))).toEqual(prices({ ...item(1), ...item(2), ...item(3), ...item(4) }));
  });
});
