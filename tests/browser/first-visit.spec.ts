import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { title } from './helpers';

for (const viewport of [{ width: 375, height: 667 }, { width: 1360, height: 850 }]) {
  test(`a first visit explains itself and leads to a page of my own, ${viewport.width} pixels wide`, async ({ browser }) => {
    test.setTimeout(60_000);
    const context = await browser.newContext({ viewport, permissions: ['clipboard-read', 'clipboard-write'] });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => message.type() === 'error' && errors.push(message.text()));
    await page.goto('/');
    const start = page.getByRole('button', { name: 'Start writing' });
    await expect(start).toBeInViewport({ ratio: 1 });
    await expect(page.getByText('Sam and Claude are recordings')).toBeVisible();
    await expect(page.locator('.stage')).toBeInViewport();
    await page.locator('.tag').getByRole('switch', { name: 'Show Sam (recorded)’s sheet' }).click();
    await expect(page.getByRole('status')).toHaveText('Sam (recorded)’s work is off the page. Nothing is deleted.');
    await expect(page.getByRole('img', { name: 'The finished page as you have it now' })).not.toContainText('Bring a lantern');
    expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id, nodes }) => `${id}: ${nodes[0]!.target}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await start.click();
    await page.waitForURL(/\/p\/.{22}$/);
    const status = page.getByRole('status');
    await expect(status).toContainText('Live. Choose any line');
    await expect(page.getByRole('list', { name: 'Authors' })).toHaveText(/Sam\s*Recorded\s*Claude\s*AI, recorded\s*Guest \(you\)/);

    await title(page).click();
    await page.keyboard.type('Mine ');
    await expect(page.locator('.cursor'), 'the recording works elsewhere while I write').toContainText('is writing here', { timeout: 10_000 });
    await page.keyboard.press('Enter');
    await expect(status, 'first says whose words are underneath').toContainText('kept underneath');
    await expect(status).toContainText('Now pull the page apart', { timeout: 16_000 });
    await expect(page.locator('aside')).toContainText('Beeswax, poured', { timeout: 10_000 });
    await page.getByRole('button', { name: 'Pause the recordings' }).click();
    const changes = await page.locator('[data-change]').count();
    await page.waitForTimeout(6_000);
    expect(await page.locator('[data-change]').count()).toBe(changes);
    await expect(title(page)).toContainText('Mine');

    await page.getByRole('button', { name: 'Invite' }).click();
    await expect(status).toContainText('Link copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}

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
