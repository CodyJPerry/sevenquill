import { expect, test, type Browser, type Page } from '@playwright/test';

async function join(browser: Browser, link: string, name: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(link);
  await page.getByLabel('Pick a name to start editing').fill(name);
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.getByRole('status')).toContainText('Live');
  return page;
}

const title = (page: Page) => page.locator('[data-line="header.title"]');

async function retitle(page: Page, text: string) {
  await title(page).click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
}

test('two browsers edit one page live', async ({ browser, page: starter }) => {
  await starter.goto('/');
  await starter.getByRole('button', { name: 'Start a page' }).click();
  await starter.waitForURL(/\/p\/.{22}$/);
  const link = starter.url();
  await starter.close();

  const ana = await join(browser, link, 'Ana');
  const ben = await join(browser, link, 'Ben');

  await test.step('a finished edit appears in the other browser', async () => {
    await retitle(ana, 'The Ember Fair');
    await expect(title(ben)).toHaveText('The Ember Fair');
  });

  await test.step('cursors appear, at the same line', async () => {
    await ana.locator('[data-line="quote.text"]').hover();
    const cursor = ben.locator('[data-cursor="Ana"]');
    await expect(cursor).toBeVisible();
    const quote = (await ben.locator('[data-line="quote.text"]').boundingBox())!;
    await expect.poll(async () => {
      const { y } = (await cursor.boundingBox())!;
      return y > quote.y && y < quote.y + quote.height + 20;
    }).toBe(true);
  });

  await test.step('text being typed is kept when someone else edits the same line', async () => {
    await title(ben).click();
    await ben.keyboard.press('ControlOrMeta+a');
    await ben.keyboard.type('Half typed');
    await retitle(ana, 'Changed underneath');
    await expect(title(ana)).toHaveText('Changed underneath');
    await expect(title(ben)).toHaveText('Half typed');
    await ben.keyboard.press('Escape');
    await expect(title(ben)).toHaveText('Changed underneath');
  });

  await test.step('a refresh brings back the same page and the same author', async () => {
    await ana.reload();
    await expect(title(ana)).toHaveText('Changed underneath');
    await expect(ana.getByLabel('Authors')).toContainText('Ana (you)');
    await expect(ana.getByLabel('Authors').getByRole('listitem')).toHaveCount(2);
  });

  await test.step('text that is too long is not saved, but is kept on screen', async () => {
    await retitle(ana, 'x'.repeat(501));
    await expect(ana.getByRole('alert')).toContainText('x'.repeat(501));
    await expect(title(ana)).toHaveText('Changed underneath');
  });
});

test('a link to a page that does not exist says so', async ({ page }) => {
  await page.goto('/p/AAAAAAAAAAAAAAAAAAAAAA');
  await expect(page.getByRole('heading')).toHaveText('This page doesn’t exist');
});
