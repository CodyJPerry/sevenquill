import { expect, test, type Page } from '@playwright/test';
import { join, retitle, startPage, title } from './helpers';

const layerSwitch = (page: Page, name: string) => page.getByRole('switch', { name: `Show ${name} layer` });
const layer = (page: Page, name: string) => page.getByRole('region', { name: `${name} layer` });

test('layers and changes switch on and off, for one person only', async ({ browser }) => {
  const link = await startPage(browser);
  const ana = await join(browser, link, 'Ana');
  const ben = await join(browser, link, 'Ben');
  await retitle(ana, 'Ana’s title');
  await expect(title(ben)).toHaveText('Ana’s title');
  await retitle(ben, 'Ben’s title');
  await expect(title(ana)).toHaveText('Ben’s title');

  await test.step('a covered change names the one on top', async () => {
    await expect(layer(ana, 'Your')).toContainText('Covered by Ben’s later edit: Wrote “Ben’s title”');
  });

  await test.step('switching a layer off brings back what was underneath, but not for others', async () => {
    await layerSwitch(ana, 'Ben’s').click();
    await expect(title(ana)).toHaveText('Ana’s title');
    await expect(layer(ana, 'Your')).not.toContainText('Covered');
    await expect(title(ben)).toHaveText('Ben’s title');
  });

  await test.step('switches are remembered after a refresh', async () => {
    await ana.reload();
    await expect(layerSwitch(ana, 'Ben’s')).toHaveAttribute('aria-checked', 'false');
    await expect(title(ana)).toHaveText('Ana’s title');
  });

  await test.step('a single change can be switched off by keyboard', async () => {
    await ana.getByRole('switch', { name: 'Show change: Wrote “Ana’s title”' }).press('Space');
    await expect(title(ana)).toHaveText('Winter Market');
    await layerSwitch(ana, 'Ben’s').press('Enter');
    await expect(title(ana)).toHaveText('Ben’s title');
  });

  await test.step('editing with your own layer off switches it back on and says so', async () => {
    await layerSwitch(ana, 'your').click();
    await retitle(ana, 'A new title');
    await expect(title(ana)).toHaveText('A new title');
    await expect(layerSwitch(ana, 'your')).toHaveAttribute('aria-checked', 'true');
    await expect(ana.getByRole('status')).toContainText('Your layer was off');
  });
});
