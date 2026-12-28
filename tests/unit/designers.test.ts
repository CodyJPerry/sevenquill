import { expect, test } from 'vitest';
import { buildSheet, changeSheet, hidesSamplePrices, shorten } from '../../designers/build';
import type { Ask } from '../../designers/claude';
import { mentionsOwner } from '../../designers/owner';
import { type Candidate, castTeam, dealLayouts, spreadLooks } from '../../designers/team';
import { CATALOG, LOOKS } from '../../src/shared/mix/catalog';
import type { AgentDraft } from '../../src/shared/mix/changes';
import { designerSheets } from '../../src/shared/mix/sheet';

const EMAIL = 'quimbyfennel@gmail.com';
const pick = <T>(all: readonly T[]) => all[Math.floor(Math.random() * all.length)]!;
const candidate = (name: string, look: Partial<Candidate['look']> = {}): Candidate => ({ name, style: 'plain', view: 'You believe less is more.', look: { palette: 'ember', type: 'loud', shape: 'soft', art: 'discs', ...look } });
const words = (...names: string[]) => Object.fromEntries(names.map(name => [name, 'Short']));
const BLOCKS = {
  header: { kind: 'header', layout: 'cover', words: words('name', 'title', 'body', 'action') },
  contact: { kind: 'contact', layout: 'strip', words: words('title', 'body', 'action') },
  story: { kind: 'story', layout: 'letter', words: words('title', 'body') },
  photo: { kind: 'photo', layout: 'full', words: words('title', 'body') },
  promise: { kind: 'promise', layout: 'shout', words: words('body') },
};
/** Gives each set of lines in turn, and remembers what it was asked. */
function scripted(...replies: unknown[][]) {
  const inputs: string[] = [];
  const ask: Ask = async ({ input, onLine }) => {
    const lines = replies[inputs.push(input) - 1] ?? [];
    lines.forEach(onLine);
    return { cost: 0 };
  };
  return { ask, inputs };
}
async function build(...replies: unknown[][]) {
  const { ask, inputs } = scripted(...replies);
  const drafts: AgentDraft[] = [];
  const result = await buildSheet({ ask, designer: candidate('Ada'), request: 'A pottery studio', email: EMAIL, layouts: dealLayouts(1)[0]!, onDraft: draft => drafts.push(draft) }).then(() => 'complete', (error: Error) => error.message);
  return { result, inputs, kinds: drafts.map(draft => (draft.type === 'block' ? draft.kind : 'look')) };
}

test('no two designers share both colors and type, however alike they were asked for', () => {
  for (let round = 0; round < 400; round++) {
    const isAlike = round % 2 === 0;
    const count = 1 + (round % 24);
    const team = spreadLooks(Array.from({ length: count }, (_, i) => candidate(`D${i}`, isAlike ? {} : { palette: pick([...LOOKS.palette, 'neon']), type: pick([...LOOKS.type, 'comic']), art: pick(LOOKS.art) })));
    expect(new Set(team.map(({ look }) => `${look.palette} ${look.type}`)).size).toBe(count);
    for (const { look } of team) for (const part of ['palette', 'type', 'shape', 'art'] as const) expect(LOOKS[part]).toContain(look[part]);
  }
});

test('swapping one designer leaves everyone else as they were', async () => {
  const team = spreadLooks(['Ada', 'Bo', 'Cleo'].map(name => candidate(name)));
  const { ask, inputs } = scripted([{ ...candidate('Bo'), name: 'bo' }, candidate('Esme'), candidate('Dov')]);
  const next = await castTeam({ ask, request: 'A studio', count: 1, existing: team, turnedDown: candidate('Esme'), email: EMAIL });
  expect(inputs[0]).toContain('Turned down, so send someone clearly different: Esme');
  expect(next.slice(0, 3)).toEqual(team);
  expect(next.map(({ name }) => name)).toEqual(['Ada', 'Bo', 'Cleo', 'Dov']);
});

test('a team that comes back too small twice is a clear failure', async () => {
  const { ask, inputs } = scripted([candidate('Ada')], []);
  await expect(castTeam({ ask, request: 'A studio', count: 3, email: EMAIL })).rejects.toThrow('too small');
  expect(inputs[1]).toContain('Cast exactly 2');
});

test('designers next to each other get different layouts', () => {
  const dealt = dealLayouts(6);
  for (const kind of Object.keys(CATALOG) as (keyof typeof CATALOG)[]) for (let i = 1; i < 6; i++) expect(dealt[i]![kind]).not.toBe(dealt[i - 1]![kind]);
});

test('names from the signed-in email are found, and ordinary words are not', () => {
  const finds = (text: string, email = EMAIL, asked = 'A clock shop') => mentionsOwner({ text }, email, asked);
  expect(finds('Quimby & Sons')).toBe(true);
  expect(finds('The Quimbys')).toBe(true);
  expect(finds('Quiet clocks, gmail nothing')).toBe(false);
  expect(finds('Quimby & Sons', EMAIL, 'A shop called Quimby')).toBe(false);
  expect(finds('Harrow Studio', 'jo@harrowdesign.com')).toBe(true);
  expect(finds('Anything', '')).toBe(false);
});

test('a long line is cut at its last whole sentence that fits', () => {
  const body = `${'A'.repeat(100)}. ${'B'.repeat(80)}.`;
  expect(shorten({ kind: 'header', words: { body, title: 'Hello' } })).toEqual({ kind: 'header', words: { body: `${'A'.repeat(100)}.`, title: 'Hello' } });
  expect(shorten({ kind: 'promise', words: { body: '**Every** clock' } })).toEqual({ kind: 'promise', words: { body: 'Every clock' } });
  expect(shorten(null)).toBeNull();
});

test('made-up prices must say they are samples', () => {
  const hides = (title: string, price: string, asked = 'A bakery') => hidesSamplePrices({ kind: 'prices', words: { title, item1Price: price } }, asked);
  expect(hides('Our bread', '$25')).toBe(true);
  expect(hides('Sample prices', '$25')).toBe(false);
  expect(hides('Precios de ejemplo', '$25')).toBe(false);
  expect(hides('Our bread', 'Ask us')).toBe(false);
  expect(hides('Our bread', '$25', 'A bakery where every loaf is $25')).toBe(false);
});

test('a complete page needs one try', async () => {
  const { result, inputs, kinds } = await build(Object.values(BLOCKS));
  expect(result).toBe('complete');
  expect(inputs).toHaveLength(1);
  expect(kinds).toEqual(['header', 'contact', 'story', 'photo', 'promise']);
});

test('a designer who misnames their layout still gets the one they were dealt', async () => {
  const misnamed = Object.values(BLOCKS).map(block => ({ ...block, layout: `${block.kind} ${block.layout}` }));
  expect(await build(misnamed)).toMatchObject({ result: 'complete', inputs: { length: 1 } });
});

test('a second try asks only for what is missing, and nothing is sent twice', async () => {
  const { header, contact, story, photo, promise } = BLOCKS;
  const { result, inputs, kinds } = await build([null, story, photo, { ...promise, words: {} }], [story, header, contact, promise]);
  expect(result).toBe('complete');
  expect(inputs[1]).toContain('header, contact, 1 more blocks');
  expect(kinds).toEqual(['story', 'photo', 'header', 'contact', 'promise']);
});

test('a page still incomplete after two tries counts as stopped', async () => {
  expect((await build([BLOCKS.header], [BLOCKS.story])).result).toBe('The page came back incomplete.');
});

test('a block naming the computer’s owner never leaves the helper', async () => {
  const { kinds } = await build([{ ...BLOCKS.story, words: { title: 'Quimby & Sons', body: 'Since always.' } }, BLOCKS.header], []);
  expect(kinds).toEqual(['header']);
});

test('a change sends only what changed, and keeps the rest of the look', async () => {
  const sheet = designerSheets([
    { type: 'look', look: candidate('Ada').look, ref: 'look-0001', author: 'ada' },
    { type: 'block', ...BLOCKS.header, kind: 'header', ref: 'head-0001', author: 'ada' },
  ]).ada!;
  const drafts: AgentDraft[] = [];
  const change = (lines: unknown[]) => changeSheet({ ask: scripted(lines).ask, designer: candidate('Ada'), request: 'A studio', email: EMAIL, sheet, wish: 'Go blue', onDraft: draft => drafts.push(draft) });
  await change([{ look: { palette: 'harbor' } }]);
  expect(drafts).toEqual([{ type: 'look', look: { ...candidate('Ada').look, palette: 'harbor' } }]);
  await expect(change([{ look: { palette: 'neon' } }])).rejects.toThrow('unchanged');
});

test('sheets put the header first and the contact block last, with the newest version of each', () => {
  const block = (kind: keyof typeof BLOCKS, ref: string, title = 'Short') => ({ type: 'block', ...BLOCKS[kind], kind, words: { ...BLOCKS[kind].words, title }, ref, author: 'ada' }) as const;
  const { blocks } = designerSheets([block('contact', 'one-0001'), block('story', 'two-0001'), block('header', 'tre-0001'), block('story', 'two-0002', 'Newer')]).ada!;
  expect(blocks.map(({ ref }) => ref)).toEqual(['tre-0001', 'two-0002', 'one-0001']);
});
