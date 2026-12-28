import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

const opening = (page: Page) => page.getByRole('region', { name: 'Headroom, a working app' });
const front = (page: Page) => opening(page).locator('.opening-layer.front');
const app = (page: Page) => front(page).frameLocator('iframe');
const designer = (page: Page, name: string) => opening(page).getByRole('button', { name, exact: true });
const wears = (page: Page, name: string) => expect(front(page).locator('.opening-who b')).toHaveText(name, { timeout: 12_000 });
/** Safari's engine doesn't know this setting for phone keyboards, says so and carries on. */
const WEBKIT_NOTICE = 'interactive-widget';
const checked = async (page: Page) => expect((await new AxeBuilder({ page }).exclude('iframe').analyze()).violations.map(({ id, nodes }) => `${id}: ${nodes[0]!.target}`)).toEqual([]);

test('the opening changes hands by itself, and words being typed survive the change', async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => message.type() === 'error' && !message.text().includes(WEBKIT_NOTICE) && errors.push(message.text()));
  await page.goto('/');
  await wears(page, 'Odette');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sevenquill. One app. Every designer’s version. Keep the best parts.');
  // A sealed frame that isn't being drawn looks like an empty page while it's uncovered.
  await opening(page).locator('.leaving').waitFor({ state: 'attached', timeout: 12_000 });
  await page.waitForTimeout(900);
  const { width, height } = page.viewportSize()!;
  const midway = await page.screenshot({ clip: { x: width * 0.42, y: height * 0.2, width: width * 0.25, height: height * 0.6 } });
  expect(midway.length, 'the next design is drawn while it is being uncovered').toBeGreaterThan(8_000);
  await wears(page, 'Brix');

  const note = () => app(page).locator('[name="note"]');
  await note().click();
  await note().pressSequentially('Garlic');
  const fun = app(page).locator('[name="category"][value="fun"]');
  await fun.evaluate((choice: HTMLInputElement) => choice.click());
  await expect(opening(page).getByRole('status')).toContainText('Paused');
  await page.waitForTimeout(8_000);
  await wears(page, 'Brix');
  await designer(page, 'Mallow').click();
  await wears(page, 'Mallow');
  await expect(note()).toHaveValue('Garlic');
  // Sorrel uses a menu where Mallow has buttons, and the choice still carries over.
  await designer(page, 'Sorrel').click();
  await wears(page, 'Sorrel');
  await expect(note()).toHaveValue('Garlic');
  await expect(app(page).locator('select[name="category"]')).toHaveValue('fun');
  expect(errors).toEqual([]);
});

for (const viewport of [{ width: 390, height: 780 }, { width: 1360, height: 850 }]) {
  test(`kept parts stay through a change and into my own copy, ${viewport.width} pixels wide`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize(viewport);
    await page.goto('/');
    await opening(page).getByRole('button', { name: 'Pause' }).click();
    // It may have been changing already. Odette is in front until that ends, so this waits for someone who can only be there once it has.
    const starting = 'Mallow';
    await designer(page, starting).click();
    await wears(page, starting);
    await opening(page).getByRole('button', { name: /^Keep / }).first().click();
    await designer(page, 'Sorrel').click();
    await wears(page, 'Sorrel');
    await expect(opening(page).getByRole('button', { name: new RegExp(`you kept ${starting}’s`) })).toBeVisible();
    await checked(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await opening(page).getByRole('button', { name: 'Mix this app (1 kept)' }).click();
    await page.waitForURL(/\/a\/.{22}$/);
    // It opens large, looking the way it was left, and says who made each part.
    const mine = async () => {
      await expect(page.getByRole('button', { name: /^Colors/ })).toContainText('Sorrel');
      const parts = page.getByRole('main').getByRole('button', { name: /^Swap / });
      await expect(parts).toHaveCount(6);
      return (await parts.evaluateAll(all => all.map(one => one.getAttribute('aria-label')!.split(', by ')[1]))).sort();
    };
    const expected = [starting, ...Array<string>(5).fill('Sorrel')];
    expect(await mine()).toEqual(expected);
    await page.reload();
    expect(await mine()).toEqual(expected);
  });
}

test('an idea is sketched, then designed, and opens as my own copy', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  const ideas = page.getByRole('region', { name: 'What should they design?' });
  await ideas.getByRole('button', { name: 'A website for a small jazz club' }).click();
  await expect(ideas.getByLabel('The plan')).toBeVisible();
  await expect(ideas.getByRole('button', { name: 'Mix The Lantern Room' })).toBeVisible({ timeout: 15_000 });
  // Scrolls first, like a person. A click in the same instant as a scroll can land where Firefox last drew the page.
  await ideas.getByRole('button', { name: 'Kiko' }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await ideas.getByRole('button', { name: 'Kiko' }).click();
  await expect(ideas.getByRole('status')).toContainText('Kiko:');
  await page.waitForTimeout(1_200);
  await checked(page);
  await ideas.getByRole('button', { name: 'Mix The Lantern Room' }).click();
  await page.waitForURL(/\/a\/.{22}$/);
  await expect(page.getByRole('banner')).toContainText('The Lantern Room');
  await expect(page.getByRole('button', { name: /^Colors/ })).toContainText('Kiko');
});

test('a designer chosen during a change is next, and is the one my copy starts from', async ({ page }) => {
  await page.goto('/');
  await wears(page, 'Odette');
  await designer(page, 'Brix').click();
  await opening(page).locator('.leaving').waitFor({ state: 'attached' });
  await designer(page, 'Sorrel').click();
  await expect(designer(page, 'Sorrel')).toHaveAttribute('aria-pressed', 'true');
  const asked = page.waitForRequest('/api/saved/headroom');
  await opening(page).getByRole('button', { name: 'Mix this app' }).click();
  expect((await asked).postDataJSON()).toEqual({ base: 'Sorrel', parts: {} });
  await page.waitForURL(/\/a\/.{22}$/);
  await page.goBack();
  await wears(page, 'Odette');
  await designer(page, 'Brix').click();
  await opening(page).locator('.leaving').waitFor({ state: 'attached' });
  await designer(page, 'Sorrel').click();
  await wears(page, 'Sorrel');
});

test('with less motion nothing changes by itself, and choosing a designer is immediate', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await wears(page, 'Odette');
  await page.waitForTimeout(8_500);
  await wears(page, 'Odette');
  await designer(page, 'Vanko').focus();
  await page.keyboard.press('Enter');
  await wears(page, 'Vanko');
  await expect(designer(page, 'Vanko')).toBeFocused();
  await page.getByRole('button', { name: 'A planner for a vegetable garden' }).click();
  await expect(page.getByRole('button', { name: 'Mix Plot Week' })).toBeVisible();
});

test('a copy that can’t be made says so', async ({ page }) => {
  await page.route('/api/saved/headroom', route => route.abort());
  await page.goto('/');
  await page.getByRole('button', { name: /^Mix this app/ }).click();
  await expect(opening(page).getByRole('status')).toContainText('couldn’t be made');
  await expect(page.getByRole('button', { name: /^Mix this app/ })).toBeEnabled();
});

test('a wrong link and a missing public page say so', async ({ page }) => {
  await page.goto(`/p/${'A'.repeat(22)}`);
  await expect(page.getByRole('heading', { name: 'This page doesn’t exist' })).toBeVisible();
  await page.goto(`/live/${'A'.repeat(22)}`);
  await expect(page.getByRole('heading', { name: 'Nothing is published here' })).toBeVisible();
});

test('if the app can’t load, the page says so instead of staying blank', async ({ page }) => {
  await page.route(/\/(src|assets)\/.*\.(js|tsx)/, route => route.abort());
  await page.goto('/');
  await expect(page.getByText('This is taking longer than it should')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Reload' })).toBeVisible();
});
