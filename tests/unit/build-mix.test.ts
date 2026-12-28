import { describe, expect, test } from 'vitest';
import { buildMix } from '../../src/shared/mix/build-mix';
import { type BlockKind, type Look, mayMake, type MixDraft, type UnsentMixChange } from '../../src/shared/mix/changes';

/** Each change is named by its `ref`, so a test reads like the page's history. */
const by = (author: string, ref: string, draft: MixDraft): UnsentMixChange => ({ ...draft, ref, author });
const look = (name: string): Look => ({ palette: name, art: name, type: name, shape: name });
const block = (agent: string, kind: BlockKind, ref = `${agent}-${kind}`, words: Record<string, string> = { title: `${agent} title`, body: `${agent} body` }) =>
  by(agent, ref, { type: 'block', kind, layout: 'wide', words });
const pick = (ref: string, version: string, above: BlockKind[] = [], author = 'you') => by(author, ref, { type: 'pick', version, above });
const edit = (ref: string, version: string, value: string, field = 'title') => by('you', ref, { type: 'set', version, field, value });
const without = (...names: string[]) => (change: UnsentMixChange) => !names.includes(change.author) && !names.includes(change.ref);

const KINDS: BlockKind[] = ['header', 'story', 'prices'];
const SHEETS = ['juno', 'wren', 'otto'].flatMap(agent => [by(agent, `${agent}-look`, { type: 'look', look: look(agent) }), ...KINDS.map(kind => block(agent, kind))]);
const mixOf = (mine: UnsentMixChange[], isOn?: (change: UnsentMixChange) => boolean) => buildMix([...SHEETS, ...mine], isOn);
const shown = (mix: ReturnType<typeof buildMix>) => mix.blocks.map(({ kind, agent }) => `${agent} ${kind}`);

test('agents fill their own sheets and never touch the page', () => {
  const mix = mixOf([]);
  expect(mix.blocks).toEqual([]);
  expect(mix.look).toBeNull();
  expect(mix.sheets.juno).toEqual({ look: 'juno-look', blocks: { header: 'juno-header', story: 'juno-story', prices: 'juno-prices' } });
});

describe('swapping', () => {
  const swapped = [pick('first', 'wren-header'), pick('story', 'juno-story', ['header']), pick('second', 'otto-header')];

  test('the latest pick shows, in the same place, and covers the earlier one', () => {
    const mix = mixOf(swapped);
    expect(shown(mix)).toEqual(['otto header', 'juno story']);
    expect(mix.statuses.get('first')).toEqual({ kind: 'covered', by: 'second' });
  });

  test('switching an agent off brings the earlier pick back, and says what the later one waits for', () => {
    const mix = mixOf(swapped, without('otto'));
    expect(shown(mix)).toEqual(['wren header', 'juno story']);
    expect(mix.statuses.get('second')).toEqual({ kind: 'waiting', for: 'otto-header' });
  });

  test('a swap in the middle of the page keeps its place', () => {
    const mix = mixOf([pick('a', 'wren-header'), pick('b', 'wren-story', ['header']), pick('c', 'wren-prices', ['story', 'header']), pick('d', 'juno-prices', ['header'])]);
    expect(shown(mix)).toEqual(['wren header', 'wren story', 'juno prices']);
  });
});

describe('versions', () => {
  const revised = [pick('mine', 'juno-header'), block('juno', 'header', 'juno-header-2', { title: 'Newer', body: 'juno body' })];

  test('a newer version stays on its sheet until someone picks it', () => {
    const mix = mixOf(revised);
    expect(mix.blocks[0]).toMatchObject({ words: { title: 'juno title' }, version: 'juno-header', newer: 'juno-header-2' });
    expect(mix.sheets.juno!.blocks.header).toBe('juno-header-2');
    expect(mixOf([...revised, pick('update', 'juno-header-2')]).blocks[0]).toMatchObject({ words: { title: 'Newer' }, newer: null });
  });

  test('an older version picked on purpose still offers the newer one', () => {
    expect(mixOf([...revised, pick('update', 'juno-header-2'), pick('back', 'juno-header')]).blocks[0]).toMatchObject({ version: 'juno-header', newer: 'juno-header-2' });
  });

  test('your edit follows to a newer version where that line is unchanged, and waits where it was rewritten', () => {
    const mix = mixOf([...revised, edit('my-title', 'juno-header', 'My title'), edit('my-body', 'juno-header', 'My body', 'body'), pick('update', 'juno-header-2')]);
    expect(mix.blocks[0]!.words).toEqual({ title: 'Newer', body: 'My body' });
    expect(mix.statuses.get('my-title')).toEqual({ kind: 'waiting', for: 'update' });
    expect(mix.statuses.get('my-body')).toEqual({ kind: 'showing' });
  });
});

describe('edits', () => {
  const edited = [pick('wrens', 'wren-header'), edit('words', 'wren-header', 'Mine'), pick('ottos', 'otto-header')];

  test('wait when their block is swapped out, and return when it is swapped back', () => {
    const swapped = mixOf(edited);
    expect(swapped.blocks[0]!.words.title).toBe('otto title');
    expect(swapped.statuses.get('words')).toEqual({ kind: 'waiting', for: 'ottos' });
    const back = mixOf([...edited, pick('again', 'wren-header')]);
    expect(back.blocks[0]).toMatchObject({ words: { title: 'Mine' }, editedBy: { title: 'you' } });
  });

  test('never land on another agent’s block, even when the words match', () => {
    const same = { title: 'Welcome' };
    const mix = buildMix([block('juno', 'header', 'j', same), block('wren', 'header', 'w', same), pick('a', 'j'), edit('words', 'j', 'Mine'), pick('b', 'w')]);
    expect(mix.blocks[0]!.words.title).toBe('Welcome');
  });

  test('the latest edit to a line covers the one before', () => {
    const mix = mixOf([pick('wrens', 'wren-header'), edit('one', 'wren-header', 'One'), edit('two', 'wren-header', 'Two')]);
    expect(mix.blocks[0]!.words.title).toBe('Two');
    expect(mix.statuses.get('one')).toEqual({ kind: 'covered', by: 'two' });
  });

  test('never blame a switched-off pick that would not bring them back', () => {
    const mix = mixOf(edited, without('wrens', 'ottos'));
    expect(mix.statuses.get('words')).toEqual({ kind: 'waiting', for: 'wrens' });
  });

  test('say which pick is off, or which removal took the block away', () => {
    expect(mixOf(edited.slice(0, 2), without('wrens')).statuses.get('words')).toEqual({ kind: 'waiting', for: 'wrens' });
    const removed = [...edited.slice(0, 2), by('you', 'gone', { type: 'remove', kind: 'header' })];
    expect(mixOf(removed).statuses.get('words')).toEqual({ kind: 'waiting', for: 'gone' });
  });
});

describe('places', () => {
  test('a block falls back to the nearest one above that is still there', () => {
    const mine = [pick('a', 'wren-header'), pick('b', 'juno-story', ['header']), pick('c', 'otto-prices', ['story', 'header'])];
    expect(shown(mixOf(mine, without('juno')))).toEqual(['wren header', 'otto prices']);
  });

  test('the header is first however late it is picked', () => {
    expect(shown(mixOf([pick('a', 'juno-story'), pick('b', 'wren-header', ['story'])]))).toEqual(['wren header', 'juno story']);
  });

  test('a removed block can be picked again, and the removal is covered', () => {
    const mix = mixOf([pick('a', 'juno-story'), by('you', 'gone', { type: 'remove', kind: 'story' }), pick('b', 'wren-story')]);
    expect(shown(mix)).toEqual(['wren story']);
    expect(mix.statuses.get('gone')).toEqual({ kind: 'covered', by: 'b' });
  });

  test('the latest move wins, and a move of a removed block doesn’t outlive it', () => {
    const start = [pick('a', 'wren-header'), pick('b', 'juno-story', ['header']), pick('c', 'juno-prices', ['story', 'header'])];
    const moved = [...start, by('you', 'down', { type: 'move', kind: 'story', above: ['prices', 'header'] })];
    expect(shown(mixOf(moved))).toEqual(['wren header', 'juno prices', 'juno story']);
    const returned = mixOf([...moved, by('you', 'gone', { type: 'remove', kind: 'story' }), pick('d', 'otto-story', ['header'])]);
    expect(shown(returned)).toEqual(['wren header', 'otto story', 'juno prices']);
    expect(returned.statuses.get('down')).toEqual({ kind: 'covered', by: 'd' });
  });

  test('a second removal waits for the first', () => {
    const mix = mixOf([pick('a', 'juno-story'), by('you', 'one', { type: 'remove', kind: 'story' }), by('ben', 'two', { type: 'remove', kind: 'story' })]);
    expect(mix.statuses.get('two')).toEqual({ kind: 'waiting', for: 'one' });
  });
});

describe('looks', () => {
  const wear = (ref: string, part: 'colors' | 'type', agent: string) => by('you', ref, { type: 'pick-look', part, version: `${agent}-look` });

  test('the page wears the look of the first block picked, even after that block is swapped', () => {
    expect(mixOf([pick('a', 'wren-header'), pick('b', 'juno-story'), pick('c', 'otto-header')]).look).toEqual(look('wren'));
  });

  test('colors and type can come from different agents', () => {
    expect(mixOf([pick('a', 'wren-header'), wear('c', 'colors', 'juno'), wear('t', 'type', 'otto')]).look).toEqual({ palette: 'juno', art: 'juno', type: 'otto', shape: 'otto' });
  });

  test('an agent’s new look never recolors a page that did not pick it', () => {
    expect(mixOf([pick('a', 'juno-header'), by('juno', 'juno-look-2', { type: 'look', look: look('new') }), pick('b', 'juno-story')]).look).toEqual(look('juno'));
  });

  test('switching off the agent whose colors you wear returns the earlier ones', () => {
    expect(mixOf([pick('a', 'wren-header'), wear('c', 'colors', 'juno')], without('juno')).look).toEqual(look('wren'));
  });
});

test('people can’t write on an agent’s sheet, and agents can’t touch the page', () => {
  const types: MixDraft['type'][] = ['block', 'look', 'pick', 'pick-look', 'set', 'move', 'remove'];
  expect(types.filter(type => mayMake('agent', type))).toEqual(['block', 'look']);
  expect(types.filter(type => mayMake('person', type))).toEqual(['pick', 'pick-look', 'set', 'move', 'remove']);
});
