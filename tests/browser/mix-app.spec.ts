import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { todo } from '../pretend/app.mjs';
import { makeApp } from './make-app';

const NAMES = ['Ada', 'Bo', 'Cleo'];
const appOf = (page: Page, name: string) => page.getByRole('article', { name: `${name}’s design` }).frameLocator('iframe');
const yours = (page: Page) => page.getByLabel('Your app', { exact: true });
const yourApp = (page: Page) => yours(page).frameLocator('iframe');
/** Your app on its own screen, large and in use. */
const large = (page: Page) => page.getByRole('main').frameLocator('iframe');
const designs = (page: Page) => page.getByRole('navigation', { name: 'Where you are' }).getByRole('button', { name: 'All designs' });
const openDesign = (page: Page, name: string) => page.getByRole('button', { name: `Open ${name}’s design` }).click();
const noViolations = async (page: Page) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
};

test('parts from different designers make one working app, shared live with everyone', async ({ page, browser, baseURL }) => {
  const { path, team } = await makeApp(baseURL!, NAMES);
  team.stop();
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const friend = await (await browser.newContext()).newPage();
  await Promise.all([page.goto(path), friend.goto(path)]);
  await expect(yours(page)).toContainText('Nothing yet');
  await noViolations(page);

  await openDesign(page, 'Ada');
  await page.getByRole('button', { name: 'Take Ada’s Today' }).click();
  await expect(yours(page).getByRole('status')).toHaveText('Ada’s Today is in your app.');
  // The part nobody picked keeps its place.
  await expect(yourApp(page).getByText('To do')).toBeVisible();
  await noViolations(page);
  await openDesign(page, 'Bo');
  await page.getByRole('button', { name: 'Take Bo’s To do' }).click();
  for (const each of [page, friend]) {
    await expect(yours(each)).toContainText('2 of 2 parts');
    await expect(yourApp(each).getByText('Ada: Saturday')).toBeVisible();
    await expect(yourApp(each).getByText('Bo’s list')).toBeVisible();
  }

  // Using it moves every version here, and nobody else's.
  await page.getByRole('button', { name: 'Open your app' }).click();
  await large(page).getByRole('button', { name: 'Center it' }).click();
  await large(page).getByLabel('New step').fill('Glaze it');
  await page.keyboard.press('Enter');
  await expect(large(page).getByText('Glaze it')).toBeVisible();
  await noViolations(page);
  await designs(page).click();
  for (const name of NAMES) await expect(appOf(page, name).getByText('Glaze it')).toBeVisible();
  await expect(yourApp(friend).getByText('2 left')).toBeVisible();
  await expect(yourApp(friend).getByText('Glaze it')).toHaveCount(0);

  // The choices survive coming back, and a switch says what it did.
  await page.addInitScript(() => {
    const seen = window as { sawWall?: boolean };
    new MutationObserver(() => { seen.sawWall ||= !!document.querySelector('.app-columns'); }).observe(document, { childList: true, subtree: true });
  });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Swap Today, by Ada' })).toBeVisible();
  await expect(large(page).getByText('Ada: Saturday')).toBeVisible();
  expect(await page.evaluate(() => !!(window as { sawWall?: boolean }).sawWall), 'the wall never flashes up first').toBe(false);
  await designs(page).click();
  await expect(yours(page).getByLabel('Today')).toHaveValue(/.+/);
  await yours(page).getByRole('checkbox', { name: 'Bo' }).uncheck();
  await expect(yours(page).getByRole('status')).toHaveText('To do left your app.');
  await expect(yours(friend)).toContainText('2 of 2 parts');
  expect(errors).toEqual([]);
});

test('everything works with only a keyboard', async ({ page, baseURL }) => {
  const { path, team } = await makeApp(baseURL!, NAMES);
  team.stop();
  await page.goto(path);
  await page.getByRole('button', { name: 'Open Bo’s design' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Bo', exact: true })).toBeFocused();
  const reach = async (name: string) => {
    const target = page.getByRole('button', { name, exact: true });
    for (let i = 0; i < 30 && !(await target.evaluate(button => button === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(target).toBeFocused();
  };
  await reach('Take Bo’s Today');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'In your app: Bo’s Today. Put it back' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(yours(page)).toContainText('Nothing yet');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open Bo’s design' })).toBeFocused();
  await reach('To do');
  await page.keyboard.press('Enter');
  await reach('Take Cleo’s To do');
  await page.keyboard.press('Enter');
  await reach('Open your app');
  await page.keyboard.press('Enter');
  await reach('Choose Today');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Keep Ada’s Today' })).toBeFocused();
  await expect(large(page).getByText('Ada: Saturday')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(large(page).getByText('Bo: Saturday')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'In your app: Bo’s Today' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Swap Today, by Bo' })).toBeFocused();
  await reach('Finish and share');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Name', { exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Finish and share', exact: true })).toBeFocused();
});

test('one part lines up from everyone, and choices change only what they name', async ({ page, baseURL }) => {
  const { path, team, designers } = await makeApp(baseURL!, NAMES);
  await page.goto(path);
  await page.getByRole('navigation', { name: 'Views' }).getByRole('button', { name: 'To do' }).click();
  for (const name of NAMES) {
    await expect(appOf(page, name).getByText(`${name}’s list`)).toBeVisible();
    await expect(appOf(page, name).getByText('Saturday')).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Take Cleo’s To do' }).click();
  const paper = () => yourApp(page).locator('html').evaluate(html => html.style.getPropertyValue('--paper'));
  await expect.poll(paper).toBe('#f6e27a');
  await yours(page).getByLabel('Colors').selectOption({ label: 'Bo’s' });
  await expect.poll(paper).toBe('#10202c');
  await expect(yourApp(page).getByText('Cleo’s list')).toBeVisible();

  // A repair waits until it's wanted.
  const cleo = designers.find(({ name }) => name === 'Cleo')!;
  team.submit(cleo.id, { type: 'part', part: 'todo', html: todo('Cleo tried again') });
  await team.settled();
  await expect(yourApp(page).getByText('Cleo’s list')).toBeVisible();
  await page.getByRole('button', { name: 'Take Cleo’s newer one' }).click();
  await expect(yourApp(page).getByText('Cleo tried again')).toBeVisible();
  await yours(page).getByLabel('To do').selectOption('Nobody yet');
  await expect(yours(page)).toContainText('Nothing yet');
  await page.getByRole('button', { name: 'Everyone' }).click();
  await openDesign(page, 'Ada');
  await page.getByRole('button', { name: 'Take everything' }).click();
  await expect(yours(page)).toContainText('2 of 2 parts');
  await expect(yours(page).getByRole('status')).toHaveText('Your app is all Ada’s now. Swap any part you like.');
  team.stop();
});

test('the wall fits the window, and every part answers a press wherever you touch it', async ({ page, baseURL }) => {
  const { path, team } = await makeApp(baseURL!, NAMES);
  team.stop();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(path);
  await expect(appOf(page, 'Cleo').getByText('Cleo’s list')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
  for (const name of NAMES) expect((await page.getByRole('article', { name: `${name}’s design` }).boundingBox())!.height).toBeGreaterThan(400);
  await openDesign(page, 'Ada');
  const take = page.getByRole('button', { name: 'Take Ada’s To do' });
  await expect(take).toBeVisible();
  // The button sits exactly over the part it takes, after the frame is shrunk to fit.
  const frame = page.getByRole('article', { name: 'Ada’s design' }).locator('iframe');
  const part = await appOf(page, 'Ada').locator('[data-part="todo"]').evaluate(async host => {
    await Promise.all(host.getAnimations().map(animation => animation.finished));
    const { x, y, width, height } = host.getBoundingClientRect();
    return { x, y, width, height };
  });
  await expect.poll(async () => {
    const box = (await take.boundingBox())!;
    const outer = await frame.evaluate(element => { const { x, y, width } = element.getBoundingClientRect(); return { x, y, scale: width / (element as HTMLIFrameElement).offsetWidth }; });
    return Math.max(...[box.x - outer.x - part.x * outer.scale, box.y - outer.y - part.y * outer.scale, box.width - part.width * outer.scale, box.height - part.height * outer.scale].map(Math.abs));
  }).toBeLessThan(2);
  await take.scrollIntoViewIfNeeded();
  const missed = await take.evaluate(button => {
    const { x, y, width, height } = button.getBoundingClientRect();
    return [0.1, 0.3, 0.5, 0.7, 0.9].flatMap(across => [0.1, 0.5, 0.9].map(down => [x + width * across, y + height * down] as const)).filter(([left, top]) => top > 0 && top < innerHeight && !button.contains(document.elementFromPoint(left, top)));
  });
  expect(missed).toEqual([]);
  // In use, the same spot belongs to the app.
  await page.getByRole('button', { name: 'Use it', exact: true }).click();
  await appOf(page, 'Ada').getByRole('button', { name: 'Center it' }).click();
  await expect(appOf(page, 'Bo').getByText('1 left')).toBeVisible();
});

test('on a phone, a tap takes a part and nothing is too wide', async ({ browser, baseURL }) => {
  const { path, team } = await makeApp(baseURL!, NAMES);
  team.stop();
  const page = await (await browser.newContext({ viewport: { width: 375, height: 700 }, hasTouch: true, isMobile: true, baseURL })).newPage();
  await page.goto(path);
  await page.getByRole('button', { name: 'Open Ada’s design' }).tap();
  await page.getByRole('button', { name: 'Take Ada’s To do' }).tap();
  await expect(yours(page)).toContainText('1 of 2 parts');
  await page.getByRole('navigation', { name: 'Views' }).getByRole('button', { name: 'Cleo' }).tap();
  await page.getByRole('button', { name: 'Take Cleo’s Today' }).tap();
  await expect(yours(page)).toContainText('2 of 2 parts');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.getByRole('button', { name: 'Open your app' }).tap();
  await large(page).getByRole('button', { name: 'Center it' }).tap();
  await expect(large(page).getByText('1 left')).toBeVisible();
  await page.getByRole('button', { name: 'Swap To do, by Ada' }).tap();
  await page.getByRole('button', { name: 'Keep Cleo’s To do' }).tap();
  await expect(large(page).getByText('Cleo’s list')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await noViolations(page);
});

test('dropdown arrows have room, and the panel never squeezes its heading', async ({ page, baseURL }) => {
  const { path, team } = await makeApp(baseURL!, NAMES);
  team.stop();
  await page.goto(path);
  await expect(yours(page)).toContainText('Nothing yet');
  const dropdowns = yours(page).getByRole('combobox');
  expect(await dropdowns.count()).toBeGreaterThan(0);
  // Browsers ignore padding when they draw their own arrow, so ours has to be the one showing.
  expect(await dropdowns.evaluateAll(all => all.filter(one => {
    const { appearance, paddingRight, backgroundImage } = getComputedStyle(one);
    return appearance !== 'none' || parseFloat(paddingRight) < 32 || !backgroundImage.includes('gradient');
  }).length)).toBe(0);
  for (const width of [1360, 900, 375]) {
    await page.setViewportSize({ width, height: 800 });
    const count = yours(page).getByText('Nothing yet', { exact: true });
    expect(await count.evaluate(element => element.getBoundingClientRect().height / parseFloat(getComputedStyle(element).lineHeight))).toBeLessThan(1.5);
  }
});
