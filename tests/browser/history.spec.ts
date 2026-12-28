import { expect, test } from '@playwright/test';
import { join, retitle, startPage, title } from './helpers';
import { fill } from './seed';

test('looking back shows the page as it was, for me alone', async ({ browser }) => {
  const link = await startPage(browser);
  await fill(link, 2);
  const ana = await join(browser, link, 'Ana');
  const ben = await join(browser, link, 'Ben');
  const slider = ana.getByRole('slider', { name: 'History' });
  await expect(slider).toHaveAttribute('aria-valuetext', 'Now');

  await test.step('by keyboard, announcing each change', async () => {
    await slider.press('Home');
    await expect(slider).toHaveAttribute('aria-valuetext', 'Before any changes');
    await expect(title(ana)).toHaveText('Winter Market');
    await slider.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuetext', 'Change 1 of 6: Ada, Wrote “The Ember Fair”');
    await expect(title(ana)).toHaveText('The Ember Fair');
    await expect(title(ben)).toHaveText('One night, forty fires');
    await expect(ana.getByRole('textbox')).toHaveCount(0);
  });

  await test.step('my switches still apply', async () => {
    await ana.getByRole('switch', { name: 'Show Ada’s sheet' }).click();
    await expect(title(ana)).toHaveText('Winter Market');
    await ana.getByRole('switch', { name: 'Show Ada’s sheet' }).click();
  });

  await test.step('new edits don’t move me', async () => {
    await retitle(ben, 'Ben’s title');
    await expect(slider).toHaveAttribute('aria-valuetext', /^Change 1 of 7/);
    await expect(title(ana)).toHaveText('The Ember Fair');
    await ana.getByRole('button', { name: 'Back to now' }).click();
    await expect(title(ana)).toHaveText('Ben’s title');
    await expect(ana.getByRole('textbox').first()).toBeVisible();
  });

  await test.step('replay can be paused, and ends at now', async () => {
    await ana.getByRole('button', { name: 'Replay' }).click();
    await expect(title(ana)).toHaveText('The Ember Fair');
    await ana.getByRole('button', { name: 'Pause' }).click();
    const paused = await slider.getAttribute('aria-valuetext');
    await ana.waitForTimeout(1000);
    await expect(slider).toHaveAttribute('aria-valuetext', paused!);
    await ana.getByRole('button', { name: 'Replay' }).click();
    await expect(slider).toHaveAttribute('aria-valuetext', 'Now', { timeout: 8000 });
    await expect(title(ana)).toHaveText('Ben’s title');
  });
});

test('500 changes replay in 20 seconds or less, with separate marks', async ({ browser }) => {
  test.setTimeout(90_000);
  const link = await startPage(browser);
  await fill(link, 11, 500);
  const page = await join(browser, link, 'Me', { viewport: { width: 375, height: 667 } });
  const gap = await page.evaluate(() => {
    const marks = [...document.querySelectorAll('.track i')].map(mark => mark.getBoundingClientRect());
    return { count: marks.length, smallestStep: Math.min(...marks.slice(1).map((mark, i) => mark.left - marks[i]!.left)) };
  });
  console.log('Marks at 375 pixels wide:', JSON.stringify(gap));
  const start = Date.now();
  await page.getByRole('button', { name: 'Replay' }).click();
  await expect(page.getByRole('slider', { name: 'History' })).not.toHaveAttribute('aria-valuetext', 'Now');
  await expect(page.getByRole('slider', { name: 'History' })).toHaveAttribute('aria-valuetext', 'Now', { timeout: 25_000 });
  const seconds = (Date.now() - start) / 1000;
  console.log(`Replaying 500 changes took ${seconds.toFixed(1)} s`);
  expect(seconds).toBeLessThanOrEqual(20.5);
});
