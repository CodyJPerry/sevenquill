import { expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';

/** Makes a page, with or without the recorded people, and returns its link. */
export async function startPage(browser: Browser, isRecorded = false): Promise<string> {
  const page = await browser.newPage();
  await page.goto('/');
  const response = await page.request.post(isRecorded ? '/api/pages?recorded' : '/api/pages');
  const { pageId } = (await response.json()) as { pageId: string };
  const link = new URL(`/p/${pageId}`, page.url()).href;
  await page.close();
  return link;
}

export async function join(browser: Browser, link: string, name: string, options: BrowserContextOptions = {}) {
  const context = await browser.newContext(options);
  // Remembers the live connection, so a test can cut it.
  await context.addInitScript(() => {
    window.WebSocket = class extends WebSocket {
      constructor(...details: ConstructorParameters<typeof WebSocket>) {
        super(...details);
        Object.assign(window, { liveSocket: this });
      }
    };
  });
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

/** Turning the network off alone leaves an open connection running. */
export async function goOffline(page: Page) {
  await page.context().setOffline(true);
  await page.evaluate(() => {
    const { liveSocket } = window as unknown as { liveSocket: WebSocket };
    liveSocket.close();
    // Without a network, the browser can wait a long time for the server to agree. A real drop doesn't.
    liveSocket.dispatchEvent(new CloseEvent('close'));
  });
  await expect(page.getByRole('status')).toContainText('You’re offline');
}
