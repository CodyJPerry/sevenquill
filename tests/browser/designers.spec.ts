import { type ChildProcess, spawn } from 'node:child_process';
import { delimiter, join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

// The real helper, with a pretend Claude Code first in line on its PATH.
const PORT = 5221;
const HELPER = `http://localhost:${PORT}`;
let helper: ChildProcess;

test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ baseURL }) => {
  test.setTimeout(60_000);
  const pretend = join(import.meta.dirname, '..', 'pretend');
  helper = spawn(process.execPath, ['designers/start.mjs', baseURL!], { env: { ...process.env, PORT: String(PORT), PATH: `${pretend}${delimiter}${process.env.PATH}` }, stdio: ['ignore', 'inherit', 'inherit'] });
  await expect.poll(() => fetch(`${HELPER}/state`).then(({ ok }) => ok, () => false), { timeout: 50_000 }).toBe(true);
});
test.afterAll(() => void helper.kill());

async function meet(page: Page, request: string, count: number) {
  await page.goto(HELPER);
  // Whichever screen the last test left behind.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const newApp = page.getByRole('button', { name: 'New app' });
  if (await newApp.isVisible()) await newApp.click();
  await page.getByLabel('Describe an app, website, tool or game').fill(request);
  await page.getByText(String(count), { exact: true }).click();
  await page.getByRole('button', { name: 'Meet the team' }).click();
  await expect(page.getByRole('list').last().getByRole('listitem')).toHaveCount(count);
}
async function build(page: Page): Promise<string> {
  const opened = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Start building' }).click();
  await (await opened).close();
  return (await page.getByRole('link', { name: /Watch it live|Open the page/ }).getAttribute('href'))!;
}
const noViolations = async (page: Page) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
};
const designOf = (page: Page, name: string) => page.getByRole('article', { name: `${name}’s design` });
const appOf = (page: Page, name: string) => designOf(page, name).frameLocator('iframe');

test('a team is met, swapped and designs one working app, and one failing stops nobody else', async ({ page, browser }) => {
  test.setTimeout(60_000);
  await meet(page, 'A tricky pottery planner', 3);
  await noViolations(page);
  await page.getByRole('button', { name: 'Swap Bo for someone else' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Ada', 'Cleo', 'Faye']);

  const guest = await (await browser.newContext()).newPage();
  await guest.goto(await build(page));
  await expect(guest.getByRole('heading', { name: 'Clay Days' })).toBeVisible();
  await expect(guest.getByRole('banner').getByRole('status')).toHaveText('2 of 3 designers finished. 1 stopped early.', { timeout: 40_000 });
  await expect(page.getByText('Faye lost the thread.')).toBeVisible();
  // Ada's heading was cut off, so it was sent back. Cleo's first try named whoever is signed in.
  await expect(appOf(guest, 'Ada').getByRole('heading')).toHaveText('Ada fixed it');
  await expect(appOf(guest, 'Cleo').getByRole('heading')).toHaveText('Cleo says hello');
  await expect(designOf(guest, 'Ada').locator('.app-progress')).toHaveCount(0);
  await noViolations(guest);
  await noViolations(page);

  await guest.getByRole('button', { name: 'Open Ada’s design' }).click();
  await guest.getByRole('button', { name: 'Use it', exact: true }).click();
  await appOf(guest, 'Ada').getByRole('button', { name: 'Center it' }).click();
  await expect(appOf(guest, 'Ada').getByText('1 left')).toBeVisible();
  await guest.getByRole('button', { name: 'Start over' }).click();
  await expect(appOf(guest, 'Ada').getByText('2 left')).toBeVisible();
  await guest.getByRole('button', { name: 'Phone', exact: true }).click();
  // The pointer is still over the button, and its words must stay readable.
  const [words, behind] = await guest.getByRole('button', { name: 'Phone', exact: true }).evaluate(button => {
    const { color, backgroundColor } = getComputedStyle(button);
    return [color, backgroundColor].map(value => value.match(/\d+/g)!.slice(0, 3).reduce((sum, n) => sum + Number(n), 0));
  });
  expect(Math.abs(words! - behind!)).toBeGreaterThan(400);
  await expect(appOf(guest, 'Ada').getByText('2 left')).toBeVisible();
  await guest.getByRole('button', { name: 'All designs' }).click();
  await expect(designOf(guest, 'Cleo')).toBeVisible();
  await guest.reload();
  await expect(appOf(guest, 'Ada').getByRole('heading')).toHaveText('Ada fixed it');
});

test('a guest watches the plan and each part being written, and Stop stops everyone', async ({ page, browser }) => {
  test.setTimeout(60_000);
  await meet(page, 'A pottery planner, slowly', 3);
  const guest = await (await browser.newContext({ viewport: { width: 375, height: 720 } })).newPage();
  const watched: string[] = [];
  guest.on('websocket', socket => socket.on('framereceived', ({ payload }) => watched.push(String(payload))));
  await guest.goto(await build(page));
  await expect(guest.getByLabel('The plan')).toContainText('To do');
  // A button turns gold once its code is written.
  await expect(guest.getByText('2 of 2 buttons have their code.')).toBeVisible();
  const ada = designOf(guest, 'Ada');
  await expect(ada.getByLabel('0 of 2 parts made')).toBeVisible({ timeout: 15_000 });
  await expect(ada).toContainText('Designing Today');
  await expect(ada.getByLabel('1 of 2 parts made')).toBeVisible();
  await expect(appOf(guest, 'Ada').getByText('Saturday')).toBeVisible();
  expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.getByRole('button', { name: 'Stop everyone' }).click();
  await expect(guest.getByRole('banner').getByRole('status')).toHaveText('0 of 3 designers finished. 3 stopped early.');
  await expect(page.getByRole('button', { name: 'New app' })).toBeVisible();
  expect(watched.join()).not.toMatch(/quimby/i);
});

test('six designers all finish', async ({ page }) => {
  test.setTimeout(60_000);
  await meet(page, 'A pottery planner', 6);
  await build(page);
  await expect(page.getByRole('status')).toContainText('5 of 6 finished in', { timeout: 45_000 });
});

test('no other website can start designers', async ({ request }) => {
  const data = { request: 'A studio', count: 3 };
  for (const origin of ['https://example.com', 'null', undefined]) {
    expect((await request.post(`${HELPER}/team`, { data, headers: origin ? { origin } : {} })).status()).toBe(403);
  }
  expect((await request.get(`${HELPER}/state`, { headers: { host: 'example.com' } })).status()).toBe(403);
  expect((await request.get(`${HELPER}/..%2fserver.mjs`)).status()).toBe(404);
});
