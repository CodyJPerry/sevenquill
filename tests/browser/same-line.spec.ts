import { expect, test } from '@playwright/test';
import { goOffline, join, retitle, startPage, title } from './helpers';

test('two people in one line can tell whose words show and where the others went', async ({ browser }) => {
  const link = await startPage(browser);
  const ana = await join(browser, link, 'Ana');
  const ben = await join(browser, link, 'Ben');
  const status = (page: typeof ana) => page.getByRole('status');

  await test.step('you see someone in a line before you start on it, but not their words', async () => {
    await title(ben).click();
    await ben.keyboard.type('secret');
    await expect(ana.locator('[data-cursor="Ben"]')).toContainText('Ben is writing here');
    await expect(title(ana)).toHaveClass(/other-here/);
    await expect(title(ana)).toHaveAccessibleDescription(/^Ben is writing here/);
    await expect(ana.locator('body')).not.toContainText('secret');
    const late = await join(browser, link, 'Late');
    await expect(late.locator('[data-cursor="Ben"]')).toContainText('Ben is writing here');
    await late.context().close();
    await ben.keyboard.press('Escape');
    await expect(title(ana)).not.toHaveClass(/other-here/);
  });

  await test.step('the later edit shows, and both people are told', async () => {
    await retitle(ana, 'Ana’s title');
    await expect(title(ben)).toHaveText('Ana’s title');
    await retitle(ben, 'Ben’s title');
    await expect(status(ben)).toHaveText('Your words show now. Ana’s are kept underneath, on Ana’s sheet.');
    await expect(status(ana)).toHaveText('Ben changed a line you wrote. Yours is kept underneath, on your sheet.');
    await expect(title(ana)).toHaveText('Ben’s title');
  });

  await test.step('the covered edit can be reached, and brought back', async () => {
    await ana.getByRole('button', { name: 'Show it' }).click();
    await expect(ana.locator('.found')).toContainText('Wrote “Ana’s title”');
    await expect(ana.locator('.found')).toContainText('Covered by Ben’s later edit');
    await expect(ana.locator(':focus')).toHaveAccessibleName('Show change: Wrote “Ana’s title”');
    await title(ben).click();
    await ben.getByRole('button', { name: 'over 2 earlier versions' }).click();
    await expect(ben.locator('.found')).toContainText('Wrote “Ana’s title”');
    await ana.getByRole('switch', { name: 'Show change: Wrote “Ben’s title”' }).click();
    await expect(title(ana)).toHaveText('Ana’s title');
  });
});

test('edits made while apart are explained once, after reconnecting', async ({ browser }) => {
  const link = await startPage(browser);
  const ana = await join(browser, link, 'Ana');
  const ben = await join(browser, link, 'Ben');
  const visitor = ana.locator('[data-line="quote.by"]');
  await retitle(ana, 'Ana’s title');
  await visitor.click();
  await ana.keyboard.press('ControlOrMeta+a');
  await ana.keyboard.type('Ana');
  await ana.keyboard.press('Enter');
  await expect(ben.locator('[data-line="quote.by"]')).toHaveText('Ana');

  await goOffline(ana);
  await retitle(ben, 'Ben’s title');
  await ben.locator('[data-line="quote.by"]').click();
  await ben.keyboard.press('ControlOrMeta+a');
  await ben.keyboard.type('Ben');
  await ben.keyboard.press('Enter');
  await ana.context().setOffline(false);
  await expect(ana.getByRole('status')).toHaveText('2 of your changes were covered by others. They’re kept underneath, on your sheet.', { timeout: 15_000 });
});
