import { expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';

/** Starts a page and returns its link. */
export async function startPage(browser: Browser): Promise<string> {
  const page = await browser.newPage();
  await page.goto('/');
  await page.getByRole('button', { name: 'Start a page' }).click();
  await page.waitForURL(/\/p\/.{22}$/);
  const link = page.url();
  await page.close();
  return link;
}

export async function join(browser: Browser, link: string, name: string, options: BrowserContextOptions = {}) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await page.goto(link);
  await page.getByLabel('Pick a name to start editing').fill(name);
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.getByRole('status')).toContainText('Live');
  return page;
}

export const title = (page: Page) => page.locator('[data-line="header.title"]');

export async function retitle(page: Page, text: string) {
  await title(page).click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
}
