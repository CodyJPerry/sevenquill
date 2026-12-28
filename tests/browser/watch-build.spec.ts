import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { AppConnection } from '../../src/client/apps/app-connection';
import type { Blueprint } from '../../src/shared/blueprint/blueprint';
import { BLUEPRINT, LOOK, PROGRAM, SHELL, todo } from '../pretend/app.mjs';

test('a design assembles on screen from what its designer has written, and unsafe pieces never show', async ({ page, baseURL }) => {
  const { pageId, teamKey } = (await (await fetch(`${baseURL}/api/apps`, { method: 'POST' })).json()) as { pageId: string; teamKey: string };
  const team = new AppConnection({ socketAddress: `${baseURL!.replace(/^http/, 'ws')}/api/apps/${pageId}/socket`, teamKey });
  team.start();
  const { designers: [ada] } = await team.register('A pottery planner', [{ name: 'Ada', style: 'plain and warm', view: 'You believe in clay.' }]);
  await page.goto(`/a/${pageId}`);
  const plan = page.getByLabel('The plan');
  await expect(plan).toBeVisible();
  const blueprint = JSON.stringify(BLUEPRINT);
  team.tell({ designer: null, step: 'planning', part: null, text: `=== blueprint\n${blueprint.slice(0, blueprint.indexOf('"todo"'))}` });
  await expect(plan).toContainText('Sketching Today');
  await expect(plan.locator('.sketch-part')).toHaveCount(1);
  await expect(plan.locator('pre')).toHaveCount(0);
  await team.setPlan({ blueprint: BLUEPRINT as Blueprint, program: PROGRAM });
  const card = page.getByRole('article', { name: 'Ada’s design' });
  await expect(card).toContainText('Choosing colors and type');
  await expect(card.locator('.sketch-part')).toHaveCount(2);
  team.setProgress(ada!.id, 'working');
  team.submit(ada!.id, { type: 'look', look: LOOK });
  team.submit(ada!.id, { type: 'shell', css: SHELL });

  const list = card.frameLocator('iframe').locator('[data-part="todo"]');
  await expect(list.locator('.place')).toBeVisible();
  const html = todo('Steps'), write = (text: string) => team.tell({ designer: ada!.id, step: 'drawing', part: 'todo', text });
  write(html.slice(0, html.indexOf('<form')));
  await expect(list.getByRole('heading')).toHaveText('Steps');
  await expect(list.getByRole('button', { name: 'Wedge the clay' })).toBeVisible();
  await expect(list.getByRole('textbox')).toHaveCount(0);
  await expect(card.frameLocator('iframe').locator('.quill')).toHaveCSS('opacity', '1');
  // One of the rules is broken, so the last good version stays.
  write(`${html.slice(0, html.indexOf('<form'))}<img src="https://example.com/x.png">`);
  write(html.slice(0, html.indexOf('.done')));
  await expect(list.getByRole('textbox')).toBeVisible();
  await expect(list.locator('img')).toHaveCount(0);
  team.submit(ada!.id, { type: 'part', part: 'todo', html });
  await expect(card.getByLabel('1 of 2 parts made')).toBeVisible();
  await expect(list.getByRole('heading')).toHaveText('Steps');
  await expect(list.locator('.box')).toHaveCSS('background-color', 'rgb(242, 242, 242)');
  team.stop();
});

test('the whole sketch stays on screen, on a computer and a phone, and holds still for people who ask', async ({ page, baseURL }) => {
  const { blueprint, program } = JSON.parse(readFileSync('samples/lantern-clay.json', 'utf8')) as { blueprint: Blueprint; program: string };
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { pageId, teamKey } = (await (await fetch(`${baseURL}/api/apps`, { method: 'POST' })).json()) as { pageId: string; teamKey: string };
  const team = new AppConnection({ socketAddress: `${baseURL!.replace(/^http/, 'ws')}/api/apps/${pageId}/socket`, teamKey });
  team.start();
  await team.register('A pottery studio', [{ name: 'Ada', style: 'plain and warm', view: 'You believe in clay.' }]);
  await page.goto(`/a/${pageId}`);
  await expect(page.getByLabel('The plan')).toBeVisible();
  team.tell({ designer: null, step: 'planning', part: null, text: `=== blueprint\n${JSON.stringify(blueprint)}\n=== program\n${program}` });
  await expect(page.locator('.sketch-part')).toHaveCount(blueprint.parts.length);
  await expect(page.locator('.sketch .buttons i:not(.written)')).toHaveCount(0);
  for (const size of [{ width: 1360, height: 850 }, { width: 375, height: 800 }]) {
    await page.setViewportSize(size);
    await expect.poll(async () => { const box = (await page.locator('.sketch').boundingBox())!; return box.x >= 0 && box.x + box.width <= size.width + 1 && box.y + box.height <= size.height; }).toBe(true);
    expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id)).toEqual([]);
  }
  expect(await page.evaluate(() => document.querySelector('.plan')!.getAnimations({ subtree: true }).length)).toBe(0);
  team.stop();
});
