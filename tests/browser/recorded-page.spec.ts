import { expect, test } from '@playwright/test';
import { startPage, title } from './helpers';

for (const viewport of [{ width: 375, height: 667 }, { width: 1360, height: 850 }]) {
  test(`a page with recorded people plays around what I write, ${viewport.width} pixels wide`, async ({ browser }) => {
    test.setTimeout(60_000);
    const context = await browser.newContext({ viewport, permissions: ['clipboard-read', 'clipboard-write'] });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => message.type() === 'error' && errors.push(message.text()));
    await page.goto(await startPage(browser, true));
    await page.getByLabel('Pick a name to start editing').fill('Guest');
    await page.getByRole('button', { name: 'Join' }).click();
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
