import { expect, test } from 'vitest';
import type { Ask } from '../../designers/claude';
import { designApp, repairParts } from '../../designers/design';
import { mentionsOwner } from '../../designers/owner';
import { planApp, type TryPlan } from '../../designers/plan';
import { sections } from '../../designers/sections';
import { castTeam } from '../../designers/team';
import { type AppDraft, appSheets, readAppDraft, readDoing, readPlan } from '../../src/shared/blueprint/changes';
import { LIMITS } from '../../src/shared/limits';
import { designerSheets } from '../../src/shared/mix/sheet';
import { BLUEPRINT, LOOK, PROGRAM, SHELL, TOP, todo } from '../pretend/app.mjs';

const EMAIL = 'quimbyfennel@gmail.com';
const profile = (name: string) => ({ name, style: 'plain', view: 'You believe less is more.' });
const PLAN = { blueprint: BLUEPRINT, program: PROGRAM };
const section = (name: string, body: string) => `=== ${name}\n${body}\n`;
const WHOLE = { look: section('look', JSON.stringify(LOOK)), shell: section('shell', SHELL), top: section('part:top', TOP), todo: section('part:todo', todo('Hello')) };

/** Gives each reply in turn, a few letters at a time, and remembers what it was asked. */
function scripted(...replies: string[]) {
  const inputs: string[] = [];
  const ask: Ask = async ({ input, onText }) => {
    const text = replies[inputs.push(input) - 1] ?? '';
    for (let end = 7; end < text.length; end += 7) onText?.(text.slice(0, end));
    onText?.(text);
    return { text, cost: 1 };
  };
  return { ask, inputs };
}
async function design(...replies: string[]) {
  const { ask, inputs } = scripted(...replies);
  const drafts: AppDraft[] = [], written: string[] = [];
  const result = await designApp({ ask, designer: profile('Ada'), request: 'A studio', email: EMAIL, plan: PLAN, sample: '{}', onDraft: draft => drafts.push(draft), onWriting: (_, text) => written.push(text) }).then(({ cost }) => cost, (error: Error) => error.message);
  return { result, inputs, written, made: drafts.map(draft => (draft.type === 'part' ? draft.part : draft.type)) };
}

test('a reply is split into sections, and the last isn’t finished until the reply is', () => {
  const text = '=== look\n{}\n=== part:top\n```html\n<p>a === b</p>\n```\n=== shell\n.sh';
  expect(sections(text, false)).toEqual({ finished: new Map([['look', '{}'], ['part:top', '<p>a === b</p>']]), writing: { name: 'shell', body: '\n.sh' } });
  expect(sections(text, true).finished.get('shell')).toBe('.sh');
  expect(sections('Sure, here it is', true).finished.size).toBe(0);
});

test('swapping one designer leaves everyone else as they were', async () => {
  const team = ['Ada', 'Bo', 'Cleo'].map(profile);
  const { ask, inputs } = scripted([profile('bo'), profile('Esme'), profile('Quimby'), profile('Dov')].map(one => JSON.stringify(one)).join('\n'));
  const next = await castTeam({ ask, request: 'A studio', count: 1, existing: team, turnedDown: profile('Esme'), email: EMAIL });
  expect(inputs[0]).toContain('Turned down, so send someone clearly different: Esme');
  expect(next).toEqual([...team, profile('Dov')]);
});

test('a team that comes back too small twice is a clear failure', async () => {
  const { ask, inputs } = scripted(JSON.stringify(profile('Ada')), '');
  await expect(castTeam({ ask, request: 'A studio', count: 3, email: EMAIL })).rejects.toThrow('too small');
  expect(inputs[1]).toContain('Cast exactly 2');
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

const works: TryPlan = async () => ({ ok: true, value: 'sample' });
const planned = (blueprint: unknown = BLUEPRINT, program = PROGRAM) => section('blueprint', typeof blueprint === 'string' ? blueprint : JSON.stringify(blueprint)) + section('program', program);
const plan = (tryPlan: TryPlan, ...replies: string[]) => {
  const { ask, inputs } = scripted(...replies);
  return { inputs, result: planApp({ ask, request: 'A studio', email: EMAIL, tryPlan }) };
};

test('a good plan needs one try', async () => {
  const { result, inputs } = plan(works, planned());
  expect(await result).toEqual({ plan: PLAN, sample: 'sample', cost: 1 });
  expect(inputs).toHaveLength(1);
});

test('every list item has an id, even if the planner forgot to say so', async () => {
  const forgetful = structuredClone(BLUEPRINT);
  const { items } = forgetful.parts[1]!.shows;
  if (items?.type === 'list') delete items.item.id;
  expect((await plan(works, planned(forgetful)).result).plan).toEqual(PLAN);
});

test.each([
  ['isn’t JSON', planned('{oops'), 'isn’t readable JSON'],
  ['breaks the rules', planned({ ...BLUEPRINT, kind: 'poster' }), 'must be screen or site'],
  ['has no program', section('blueprint', JSON.stringify(BLUEPRINT)), 'The program is empty'],
  ['names the owner', planned({ ...BLUEPRINT, name: 'Quimby Clay' }), 'a private name'],
])('a plan that %s gets one more try, with the reason', async (_, first, reason) => {
  const { result, inputs } = plan(works, first, planned());
  expect((await result).plan).toEqual(PLAN);
  expect(inputs[1]).toContain(reason);
});

test('a program that doesn’t run gets one more try, then the plan fails', async () => {
  const { result, inputs } = plan(async () => ({ ok: false, reasons: ['missing is not defined'] }), planned(), planned());
  await expect(result).rejects.toThrow('missing is not defined');
  expect(inputs).toHaveLength(2);
});

test('a complete design needs one try, and each piece is handed over once', async () => {
  const { result, made, inputs, written } = await design(WHOLE.look + WHOLE.shell + WHOLE.top + WHOLE.todo);
  expect(result).toBe(1);
  expect(made).toEqual(['look', 'shell', 'top', 'todo']);
  expect(inputs).toHaveLength(1);
  expect(written.length).toBeGreaterThan(5);
});

test('a second try asks only for what broke the rules or was missing, and says why', async () => {
  const { result, made, inputs } = await design(WHOLE.look + section('part:todo', `${todo('Hello')}<script>x</script>`) + WHOLE.top, WHOLE.shell + WHOLE.top + WHOLE.todo);
  expect(result).toBe(2);
  expect(made).toEqual(['look', 'top', 'shell', 'todo']);
  expect(inputs[1]).toContain('the element script');
  expect(inputs[1]).toContain('it was missing');
  expect(inputs[1]).not.toContain('=== part:top');
});

test('a design still incomplete after two tries counts as stopped', async () => {
  expect((await design(WHOLE.look, WHOLE.look)).result).toContain('never followed the rules');
});

test('nothing naming the computer’s owner leaves the helper, not even half-written', async () => {
  const { made, written } = await design(WHOLE.look + WHOLE.shell + WHOLE.top + section('part:todo', todo('Quimby and family')), WHOLE.todo);
  expect(made).toEqual(['look', 'shell', 'top', 'todo']);
  expect(written.filter(text => /quimby/i.test(text))).toEqual([]);
});

test('a repair returns only the parts that were sent back, and only if they follow the rules', async () => {
  const sheet = { look: LOOK, shell: SHELL, parts: { top: TOP, todo: todo('Old') } };
  const repair = async (reply: string) => {
    const { ask, inputs } = scripted(reply);
    return { ...(await repairParts({ ask, designer: profile('Ada'), request: 'A studio', email: EMAIL, plan: PLAN, sample: '', sheet, problems: { todo: ['“Old” is cut off'] }, onWriting: () => {} })), input: inputs[0]! };
  };
  const { parts, input } = await repair(WHOLE.top + WHOLE.todo);
  expect(Object.keys(parts)).toEqual(['todo']);
  expect(input).toContain('“Old” is cut off');
  expect((await repair(section('part:todo', '<script></script>'))).parts).toEqual({});
});

test('the newest version of each piece is the one that counts', () => {
  const sheets = appSheets([
    { type: 'look', look: LOOK, author: 'ada', ref: 'made-1' }, { type: 'part', part: 'top', html: 'old', author: 'ada', ref: 'made-2' }, { type: 'part', part: 'top', html: 'bo’s', author: 'bo', ref: 'made-3' }, { type: 'part', part: 'top', html: 'new', author: 'ada', ref: 'made-4' },
  ]);
  expect(sheets).toEqual({ ada: { look: LOOK, shell: '', parts: { top: 'new' } }, bo: { look: null, shell: '', parts: { top: 'bo’s' } } });
});

test('drafts and plans keep only what they name, and refuse the rest', () => {
  expect(readAppDraft(BLUEPRINT, { type: 'part', part: 'top', html: TOP, author: 'eve' })).toEqual({ ok: true, value: { type: 'part', part: 'top', html: TOP } });
  for (const raw of [null, 'part', { type: 'part', part: 'nowhere', html: TOP }, { type: 'part', part: 'top', html: 'x'.repeat(LIMITS.app.partLength + 1) }, { type: 'look', look: { ...LOOK, ink: 'url(x)' } }, { type: 'shell', css: 7 }, { type: 'pick' }]) expect(readAppDraft(BLUEPRINT, raw).ok).toBe(false);
  expect(readPlan({ ...PLAN, extra: 1 })).toEqual({ ok: true, value: PLAN });
  expect(readPlan({ blueprint: BLUEPRINT }).ok).toBe(false);
});

test('what someone is doing is shortened, and anything unknown is dropped', () => {
  expect(readDoing({ designer: 'a', step: 'drawing', part: 'top', text: 'x'.repeat(LIMITS.app.doingLength + 9), more: 1 })).toEqual({ designer: 'a', step: 'drawing', part: 'top', text: 'x'.repeat(LIMITS.app.doingLength) });
  for (const raw of [null, { designer: 'a', step: 'hacking', part: null, text: '' }, { designer: 7, step: 'drawing', part: null, text: '' }, { designer: null, step: 'planning', part: null }]) expect(readDoing(raw)).toBeNull();
});

test('version 2 sheets put the header first and the contact block last, with the newest version of each', () => {
  const block = (kind: 'header' | 'story' | 'contact', ref: string, title = 'Short') => ({ type: 'block', kind, layout: { header: 'cover', story: 'letter', contact: 'strip' }[kind], words: { title }, ref, author: 'ada' }) as const;
  const { blocks } = designerSheets([block('contact', 'one-0001'), block('story', 'two-0001'), block('header', 'tre-0001'), block('story', 'two-0002', 'Newer')]).ada!;
  expect(blocks.map(({ ref }) => ref)).toEqual(['tre-0001', 'two-0002', 'one-0001']);
});
