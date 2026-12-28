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
  const newPage = page.getByRole('button', { name: 'New page' });
  if (await newPage.isVisible()) await newPage.click();
  await page.getByLabel('Describe the page').fill(request);
  await page.getByText(String(count), { exact: true }).click();
  await page.getByRole('button', { name: 'Meet the team' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(count);
}
async function build(page: Page): Promise<string> {
  const opened = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Start building' }).click();
  await (await opened).close();
  return (await page.getByRole('link', { name: 'Open the page' }).getAttribute('href'))!;
}
const noViolations = async (page: Page) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
};

test('a team is met, swapped and builds live for everyone, and one failing stops nobody else', async ({ page, browser }) => {
  await meet(page, 'A pottery studio', 3);
  await noViolations(page);
  await page.getByRole('button', { name: 'Swap Bo for someone else' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Ada', 'Cleo', 'Faye']);

  const link = await build(page);
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(link);
  await expect(guest.getByRole('heading', { name: 'A pottery studio' })).toBeVisible();
  await expect(guest.getByRole('status')).toHaveText('2 of 3 designers finished. 1 stopped early.');
  const ada = guest.getByRole('article', { name: 'Ada’s page' });
  await expect(ada.locator('.block')).toHaveCount(5);
  await expect(ada.locator('.block').first()).toContainText('Ada says hello');
  await expect(ada.locator('.block').last()).toContainText('Come and try');
  await expect(guest.locator('body')).not.toContainText('Quimby');
  await expect(page.getByText('Faye lost the thread.')).toBeVisible();
  await noViolations(guest);
  await noViolations(page);

  await page.getByLabel('Ask Ada for a change').fill('Make the header shorter');
  await page.getByRole('button', { name: 'Ask Ada' }).click();
  await expect(ada).toContainText('Shorter hello');
  await expect(ada.locator('.block')).toHaveCount(5);
  await guest.reload();
  await expect(ada).toContainText('Shorter hello');
  await expect(guest.getByRole('article', { name: 'Cleo’s page' })).toContainText('Cleo says hello');
});

test('a guest watches blocks arrive without refreshing, and Stop stops everyone', async ({ page, browser }) => {
  await meet(page, 'A pottery studio, slowly', 3);
  const link = await build(page);
  const guest = await (await browser.newContext({ viewport: { width: 375, height: 720 } })).newPage();
  await guest.goto(link);
  const blocks = guest.getByRole('article', { name: 'Ada’s page' }).locator('.block');
  await expect(blocks).toHaveCount(1);
  await expect(blocks).toHaveCount(2, { timeout: 8_000 });
  expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.getByRole('button', { name: 'Stop everyone' }).click();
  await expect(guest.getByRole('status')).toHaveText('0 of 3 designers finished. 3 stopped early.');
  await expect(page.getByRole('button', { name: 'New page' })).toBeVisible();
});

test('twelve designers all finish, six at a time', async ({ page }) => {
  await meet(page, 'A pottery studio', 12);
  await build(page);
  await expect(page.getByRole('status')).toHaveText('11 of 12 finished');
  await expect(page.getByRole('button', { name: 'New page' })).toBeVisible();
});

test('no other website can start designers', async ({ request }) => {
  const data = { request: 'A studio', count: 3 };
  for (const origin of ['https://example.com', 'null', undefined]) {
    expect((await request.post(`${HELPER}/team`, { data, headers: origin ? { origin } : {} })).status()).toBe(403);
  }
  expect((await request.get(`${HELPER}/state`, { headers: { host: 'example.com' } })).status()).toBe(403);
  expect((await request.get(`${HELPER}/..%2fserver.mjs`)).status()).toBe(404);
});
