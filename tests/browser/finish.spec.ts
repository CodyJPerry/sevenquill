import AxeBuilder from '@axe-core/playwright';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, type Page, test } from '@playwright/test';

const app = (page: Page) => page.getByRole('main').frameLocator('iframe');
const button = (page: Page, name: string | RegExp) => page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name });
const checked = async (page: Page) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(400);
  expect((await new AxeBuilder({ page }).exclude('iframe').analyze()).violations.map(({ id, nodes }) => `${id}: ${nodes[0]!.target}`)).toEqual([]);
};
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
const paper = (page: Page) => app(page).locator('html').evaluate(html => html.style.getPropertyValue('--paper'));

/** A visitor's own copy of the budget app, all by Odette but for one part. */
async function openCopy(page: Page) {
  await page.goto('/');
  const id = await page.evaluate(async () => {
    const answer = await fetch('/api/saved/headroom', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ base: 'Odette', parts: { limits: 'Mallow' } }) });
    const { pageId, token } = (await answer.json()) as { pageId: string; token: string };
    localStorage.setItem(`sevenquill:${pageId}:token`, token);
    return pageId;
  });
  await page.goto(`/a/${id}`);
  await expect(button(page, 'Swap Category limits, by Mallow')).toBeVisible();
  return id;
}
async function finish(page: Page, name: string) {
  await button(page, 'Finish and share').click();
  await page.getByLabel('Name', { exact: true }).fill(name);
  await button(page, 'Finish it').click();
  await page.waitForURL(/\/made\/.{22}$/);
  await expect(page).toHaveTitle(name);
  // Until the app is drawn at its full height, everything below it is still moving.
  await expect(app(page).locator('[name="amount"]')).toBeVisible();
}

for (const viewport of [{ width: 390, height: 780 }, { width: 1360, height: 850 }]) {
  test(`from my copy to a finished app someone else can start from, ${viewport.width} pixels wide`, async ({ page, browser, browserName }) => {
    test.setTimeout(60_000);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize(viewport);
    const pageId = await openCopy(page);
    await fits(page);
    await checked(page);

    // Trying one on changes the app, and moving away changes it back.
    await button(page, /^Swap Category limits/).click();
    const tray = page.getByRole('region', { name: 'Everyone’s Category limits' });
    await expect(tray.getByRole('button', { name: 'In your app: Mallow’s Category limits' })).toBeFocused();
    await expect(app(page).getByText('Your jars')).toBeVisible();
    if (viewport.width > 700) {
      await button(page, 'Keep Vanko’s Category limits').hover();
      await expect(app(page).getByText('Your jars')).toHaveCount(0);
      await expect(tray).toContainText('Trying Vanko');
      await tray.getByRole('heading').hover();
      await expect(app(page).getByText('Your jars')).toBeVisible();
    }
    await checked(page);
    await button(page, 'Keep Vanko’s Category limits').click();
    await expect(app(page).getByText('Your jars')).toHaveCount(0);
    const before = await paper(page);
    await button(page, /^Colors/).click();
    await button(page, 'Keep Kestrel’s Colors').click();
    await expect.poll(() => paper(page)).not.toBe(before);
    await page.keyboard.press('Escape');
    await fits(page);

    await finish(page, 'Rent Watch');
    await expect(page).toHaveTitle('Rent Watch');
    await expect(page.locator('dl > div').filter({ hasText: 'Category limits' })).toContainText('Vanko');
    await expect(page.locator('dl > div').filter({ hasText: 'Colors' })).toContainText('Kestrel');
    await expect(page.getByRole('link', { name: 'Keep mixing this one' })).toHaveAttribute('href', `/a/${pageId}`);
    await fits(page);
    await checked(page);

    // Someone else can use it and start from it, but never learns where it was mixed.
    const stranger = await (await browser.newContext({ viewport })).newPage();
    await stranger.goto(page.url());
    await app(stranger).locator('[name="amount"]').fill('500');
    await expect(app(stranger).locator('[name="amount"]')).toHaveValue('500');
    await expect(stranger.getByRole('link', { name: 'Keep mixing this one' })).toHaveCount(0);
    expect(await stranger.content()).not.toContain(pageId);
    await button(stranger, 'Make your own version').first().click();
    await stranger.waitForURL(/\/a\/.{22}$/);
    expect(stranger.url()).not.toContain(pageId);
    await expect(button(stranger, 'Swap Category limits, by Vanko')).toBeVisible();
    await expect(button(stranger, /^Colors/)).toContainText('Kestrel');
    expect(errors, browserName).toEqual([]);
  });
}

test('finishing again keeps the link and brings the app up to date', async ({ page }) => {
  await openCopy(page);
  await finish(page, 'First name');
  const link = page.url();
  await page.getByRole('link', { name: 'Keep mixing this one' }).click();
  await expect(page.getByRole('banner')).toContainText('First name');
  // The room allows one finish every few seconds. A test is quicker than that, so it's told why and tries again.
  await button(page, 'Finish and share').click();
  await page.getByLabel('Name', { exact: true }).fill('Second name');
  await expect(async () => {
    await button(page, 'Finish it').click({ timeout: 1_000 });
    await page.waitForURL(link, { timeout: 1_500 });
  }).toPass({ timeout: 20_000 });
  await expect(page).toHaveTitle('Second name');
});

test('the brief can be copied, read from its address, and downloaded with a preview that works offline', async ({ page, browser, browserName }) => {
  test.setTimeout(60_000);
  // Only Chromium lets a test read what was copied, so this stands in for the clipboard.
  await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (words: string) => { (window as { copied?: string }).copied = words; } } }); });
  const copied = () => page.evaluate(() => (window as { copied?: string }).copied);
  await openCopy(page);
  await finish(page, 'Rent & <b>Watch</b>');
  await button(page, 'Build it for real').click();
  await expect(page.getByRole('heading', { name: 'Now build it for real' })).toBeFocused();

  await button(page, 'Copy the prompt').click();
  const address = /http\S+\/brief/.exec((await copied())!)![0];
  const answer = await page.request.get(address);
  expect(answer.headers()['content-type']).toContain('text/markdown');
  await button(page, 'Copy the whole brief').click();
  expect(await copied()).toBe(await answer.text());

  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Download the files').click()]);
  expect(download.suggestedFilename()).toBe('rent-b-watch-b-design.zip');
  const folder = mkdtempSync(join(tmpdir(), 'sevenquill-'));
  await download.saveAs(join(folder, 'kit.zip'));
  // Another program opens it, so this isn't only our own idea of a zip.
  execFileSync('unzip', ['-q', join(folder, 'kit.zip'), '-d', folder]);
  const kit = join(folder, 'rent-b-watch-b');
  expect(readFileSync(join(kit, 'DESIGN.md'), 'utf8')).toContain('preview.html');
  expect(readFileSync(join(kit, 'reference/parts/limits.html'), 'utf8')).toContain('<');

  const offline = await (await browser.newContext({ offline: true })).newPage();
  const problems: string[] = [];
  offline.on('pageerror', error => problems.push(error.message));
  offline.on('request', request => { if (/^(http|ws)/.test(request.url())) problems.push(request.url()); });
  await offline.goto(pathToFileURL(join(kit, 'preview.html')).href);
  await expect(offline).toHaveTitle('Rent & <b>Watch</b>');
  const inside = offline.frameLocator('iframe');
  await inside.locator('[name="amount"]').fill('500');
  await inside.locator('[name="category"]').first().check();
  await inside.getByRole('button', { name: 'Will it fit?' }).click();
  await expect(inside.getByText('$500 puts Rent $500 over its limit.')).toBeVisible();
  expect(problems, browserName).toEqual([]);
});

test('a missing app, a failed start and a lost connection each say so', async ({ page }) => {
  await page.goto(`/made/${'A'.repeat(22)}`);
  await expect(page.getByRole('heading', { name: 'This app isn’t here' })).toBeVisible();
  await openCopy(page);
  await finish(page, 'Rent Watch');
  await page.route('/api/made/*', route => route.abort());
  await button(page, 'Make your own version').first().click();
  await expect(page.getByRole('alert').filter({ hasText: /./ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'The app couldn’t be opened' })).toBeVisible();
  await page.unroute('/api/made/*');
  await button(page, 'Try again').click();
  await expect(page).toHaveTitle('Rent Watch');
});

test('what you did follows you to the finished app and back, and nobody else sees it', async ({ page, browser }) => {
  test.setTimeout(60_000);
  const left = (on: Page, amount: string) => expect(app(on).getByText(amount, { exact: true }).first()).toBeVisible();
  // It starts on the first screen, before there's a copy to keep it in.
  await page.goto('/');
  await button(page, 'Mix this app').click();
  await page.waitForURL(/\/a\/.{22}$/);
  await left(page, '$1,639.50');
  const amount = app(page).locator('[name="amount"]');
  await amount.fill('12');
  await app(page).getByRole('radio', { name: 'Fun' }).check();
  await app(page).getByRole('button', { name: 'Record it' }).click();
  await left(page, '$1,627.50');
  await finish(page, 'Kitchen money');
  await left(page, '$1,627.50');
  await page.reload();
  await left(page, '$1,627.50');

  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(page.url());
  await left(stranger, '$1,639.50');

  await page.getByRole('link', { name: 'Keep mixing this one' }).click();
  await left(page, '$1,627.50');
  await page.goBack();
  await expect(page).toHaveTitle('Kitchen money');
  await button(page, 'Start over').click();
  await left(page, '$1,639.50');
  await page.reload();
  await left(page, '$1,639.50');
});

test('starting over before the app has loaded still starts it over', async ({ page }) => {
  await openCopy(page);
  await app(page).locator('[name="amount"]').fill('12');
  await app(page).getByRole('radio', { name: 'Fun' }).check();
  await app(page).getByRole('button', { name: 'Record it' }).click();
  await expect(app(page).getByText('$1,627.50', { exact: true }).first()).toBeVisible();
  await finish(page, 'Kitchen money');
  let letIn = () => {};
  const held = new Promise<void>(resolve => { letIn = resolve; });
  await page.route('**/frame', async route => { await held; await route.continue(); });
  await page.reload();
  await button(page, 'Start over').click();
  letIn();
  await expect(app(page).getByText('$1,639.50', { exact: true }).first()).toBeVisible();
});
