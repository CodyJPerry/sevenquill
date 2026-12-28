import { expect, test } from '@playwright/test';
import { Measurer } from '../../designers/measure';
import { BLUEPRINT, CUT_OFF, LOOK, PROGRAM, todo } from '../pretend/app.mjs';

const PLAN = { blueprint: BLUEPRINT, program: PROGRAM };
const PART = BLUEPRINT.parts[1]!;
let measurer: Measurer;
test.beforeAll(({ baseURL }) => { measurer = new Measurer(baseURL!); });
test.afterAll(() => measurer.close());

const check = (html: string, looks = [LOOK]) => measurer.checkPart({ plan: PLAN, part: PART, html, looks });

test('a sound part has no problems, at any width or after any action', async () => {
  expect(await check(todo('Steps'))).toEqual([]);
});

test('cut-off words are found', async () => {
  expect((await check(todo('Steps for today', CUT_OFF))).join()).toMatch(/Steps for today.*cut off|cut off.*Steps for today/);
});

test('words that only fail in a teammate’s colors are found, and it says whose', async () => {
  const pale = todo('Steps', 'h2{color:var(--main)}');
  expect(await check(pale)).toEqual([]);
  const found = await check(pale, [LOOK, { ...LOOK, main: '#e8e8e8', onMain: '#111111' }]);
  expect(found.join()).toContain('teammate’s colors');
});

test('a problem that only appears once the app is used is found', async () => {
  const found = await check(todo('Steps', '.done button{height:8px;min-height:0;overflow:hidden;line-height:40px;padding:0}'));
  expect(found.join()).toContain('after tick');
});

test('a working program says what it gives each part, and a broken one says why', async () => {
  const good = await measurer.tryPlan(PLAN);
  expect(good.ok && JSON.parse(good.value)).toMatchObject({ top: { day: 'Saturday', left: 2 } });
  const reasons = async (program: string) => { const tried = await measurer.tryPlan({ ...PLAN, program }); return tried.ok ? '' : tried.reasons.join(); };
  expect(await reasons('const start = missing;')).toContain('missing');
  expect(await reasons(PROGRAM.replace('tick(', 'tock('))).toContain('tick');
  expect(await reasons(PROGRAM.replace("day: 'Saturday',", ''))).toContain('top.day');
  expect(await reasons('for (;;);')).not.toBe('');
});
