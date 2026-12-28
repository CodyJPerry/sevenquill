import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { goOffline, join, retitle, startPage, title } from './helpers';
import { fill } from './seed';

const problems = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations.map(({ id, nodes }) => `${id}: ${nodes[0]!.target}`);

test('publishing puts exactly the preview on a page that gives nothing else away', async ({ browser }) => {
  const link = await startPage(browser);
  await fill(link, 2);
  const ana = await join(browser, link, 'Ana', { viewport: { width: 1360, height: 850 } });
  const ben = await join(browser, link, 'Ben');
  const dialog = ana.getByRole('dialog', { name: 'Publish what you see?' });
  await ana.getByRole('switch', { name: 'Show Ada’s sheet' }).click();

  await test.step('it opens at now, and says why work is held back', async () => {
    await ana.getByRole('slider', { name: 'History' }).press('Home');
    await ana.getByRole('button', { name: 'Publish' }).click();
    await expect(dialog).toContainText('Ada: Wrote “The Ember Fair”Ada’s sheet is off');
    await expect(dialog).toContainText('Bram: Wrote “Bring a lantern, leave with a l…”Waiting for Ada’s change, which is off');
    expect(await problems(ana)).toEqual([]);
  });

  await test.step('an edit arriving meanwhile stays out', async () => {
    await retitle(ben, 'Too late for this one');
    await expect(ana.locator('aside')).toContainText('Too late for this one');
    await expect(dialog.getByRole('img')).toContainText('One night, forty fires');
    await dialog.getByRole('button', { name: 'Publish to everyone' }).click();
    await expect(dialog).toBeHidden();
    await expect(ana.getByRole('status')).toContainText('Published');
  });

  await ana.getByRole('button', { name: 'Publish' }).click();
  const liveLink = await dialog.getByRole('link', { name: 'See the live page' }).getAttribute('href');
  const visitor = await (await browser.newContext({ viewport: { width: 375, height: 667 } })).newPage();
  const received: string[] = [];
  visitor.on('response', async response => received.push(response.url(), response.url().includes('/api/') ? await response.text() : ''));
  await visitor.goto(new URL(liveLink!, link).href);
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('One night, forty fires');
  await expect(visitor.locator('body')).not.toContainText('Bring a lantern');
  await expect(visitor.locator('body')).not.toContainText('Too late');
  const everything = received.join() + (await visitor.content());
  for (const secret of [link.split('/').at(-1)!, 'Ada', 'Bram', 'Too late']) expect(everything).not.toContain(secret);
  expect(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await problems(visitor)).toEqual([]);

  await dialog.getByRole('button', { name: 'Keep working' }).click();
  await ana.getByRole('switch', { name: /Show change: Wrote “Too late/ }).click();
  await ana.getByRole('button', { name: 'Publish' }).click();
  await expect(ana.getByRole('dialog', { name: 'The live page already matches' })).toBeVisible();
});

test('a failed publish keeps the dialog open and offers another try', async ({ browser }) => {
  const link = await startPage(browser);
  const ana = await join(browser, link, 'Ana', { viewport: { width: 375, height: 667 } });
  await retitle(ana, 'Nearly ready');
  await ana.getByRole('button', { name: 'Publish' }).click();
  const dialog = ana.getByRole('dialog');
  const publish = dialog.getByRole('button', { name: 'Publish to everyone' });
  // Loses the request on the way, along with the connection. Cursor messages still get through.
  await ana.evaluate(() => {
    const { liveSocket } = window as unknown as { liveSocket: WebSocket };
    const send = liveSocket.send.bind(liveSocket);
    liveSocket.send = message => (String(message).includes('"kind":"publish"') ? liveSocket.close() : send(message));
  });
  await publish.click();
  await expect(dialog.getByRole('alert')).toContainText('the live page hasn’t changed. Try again.');
  await publish.click();
  await expect(dialog).toBeHidden();

  await retitle(ana, 'Written before the tunnel');
  await ana.getByRole('button', { name: 'Publish' }).click();
  await goOffline(ana);
  await expect(dialog.getByRole('alert')).toHaveText('You’re offline. Publishing needs a connection.');
  await expect(publish).toHaveAttribute('aria-disabled', 'true');
  await expect(title(ana)).toHaveText('Written before the tunnel');
});
