import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { makeDesign } from './make-design';

const TRIO = ['Ada', 'Bo', 'Cleo'];
const TWELVE = [...TRIO, 'Dov', 'Esme', 'Finn', 'Gus', 'Hana', 'Ivo', 'June', 'Kit', 'Lark'];
const yours = (page: Page) => page.getByRole('complementary', { name: 'Your page' });
const credits = (page: Page) => page.getByRole('list', { name: 'Who made each part' }).getByRole('listitem');
const take = (page: Page, whose: string) => page.getByRole('button', { name: `Take ${whose}`, exact: true });
const wall = (page: Page) => page.getByRole('group', { name: /^The wall/ });
const positionOf = async (page: Page) => (await page.locator('.world').evaluate(element => new DOMMatrix(getComputedStyle(element).transform))) as unknown as { a: number; e: number; f: number };
/** Opens a designer's page, from the wall or from the strip beside another page. */
async function unfold(page: Page, name: string) {
  await page.getByRole('button', { name: `Open ${name}’s page` }).click();
  await expect(page.getByRole('heading', { level: 3, name })).toBeVisible();
  // Until every block has swung open.
  await page.waitForTimeout(1200);
}
const noViolations = async (page: Page) => {
  // A block on its way to your page fades as it goes. Judge the page once it has landed.
  await expect(page.locator('.flying')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id, nodes }) => [id, nodes[0]?.html.slice(0, 200)])).toEqual([]);
};
async function open(page: Page, address: string) {
  await page.goto(address);
  await expect(page.locator('.block').first()).toBeVisible();
  await expect(page.getByRole('status')).toContainText('designers finished');
}

test('blocks are taken, swapped, put back and switched off, on one page everyone shares', async ({ page, browser, baseURL }) => {
  const address = await makeDesign(baseURL!, TRIO);
  await open(page, address);
  const friend = await (await browser.newContext()).newPage();
  await open(friend, address);

  await unfold(page, 'Ada');
  await take(page, 'Ada’s header').click();
  await expect(page.getByText('Ada’s header is on your page.')).toBeVisible();
  await unfold(page, 'Bo');
  await take(page, 'Bo’s contact block').click();
  await unfold(page, 'Cleo');
  await take(page, 'Cleo’s story').click();
  await expect(credits(page)).toHaveText([/Header\s*Ada/, /Story\s*Cleo/, /Contact block\s*Bo/]);
  await expect(credits(friend)).toHaveCount(3);

  await unfold(friend, 'Bo');
  await take(friend, 'Bo’s header').click();
  await expect(friend.getByText('Bo’s header replaced Ada’s.')).toBeVisible();
  await expect(credits(page).first()).toContainText('Bo');
  await unfold(page, 'Ada');
  await expect(take(page, 'Ada’s header')).toBeVisible();

  // Switches are personal, and an earlier choice comes back.
  await page.getByLabel('Bo', { exact: true }).uncheck();
  await expect(page.getByText('Bo’s header and contact block left your page. Ada’s header came back.')).toBeVisible();
  await expect(credits(page)).toHaveCount(2);
  await expect(credits(friend)).toHaveCount(3);
  await page.reload();
  await expect(page.getByLabel('Bo', { exact: true })).not.toBeChecked();
  await expect(credits(page)).toHaveText([/Header\s*Ada/, /Story\s*Cleo/]);
  await page.getByLabel('Bo', { exact: true }).check();
  await expect(credits(page)).toHaveCount(3);

  await page.getByRole('button', { name: 'Put back Cleo’s story' }).last().click();
  await expect(credits(friend)).toHaveCount(2);
  await noViolations(page);
});

test('your page wears one look, from anyone', async ({ page, baseURL }) => {
  await open(page, await makeDesign(baseURL!, TRIO));
  await unfold(page, 'Ada');
  await take(page, 'Ada’s header').click();
  await unfold(page, 'Bo');
  await take(page, 'Bo’s story').click();
  const paper = () => yours(page).locator('.block').evaluateAll(blocks => blocks.map(block => getComputedStyle(block).backgroundColor));
  const [first, second] = await paper();
  expect(second).toBe(first);
  await yours(page).getByLabel('Colors').selectOption({ label: 'Cleo’s' });
  await expect.poll(async () => (await paper())[0]).not.toBe(first);
  const [recolored, alike] = await paper();
  expect(alike).toBe(recolored);

  await yours(page).getByRole('button', { name: 'Full size' }).click();
  const full = page.getByRole('dialog', { name: 'Your page, full size' });
  await expect(full.locator('.block')).toHaveCount(2);
  await noViolations(page);
  await full.getByRole('button', { name: 'Back to the designers' }).click();
  await expect(full).toBeHidden();
});

test('dragging lined-up blocks moves the wall and takes nothing, and the wheel zooms where you point', async ({ page, baseURL }) => {
  await open(page, await makeDesign(baseURL!, TWELVE));
  await page.getByRole('button', { name: /^Headers 12/ }).click();
  await page.waitForTimeout(700);
  const start = await positionOf(page);
  const box = (await take(page, 'Bo’s header').boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 80, box.y + 70, { steps: 4 });
  await page.mouse.up();
  const moved = await positionOf(page);
  expect([moved.e - start.e, moved.f - start.f].map(Math.round)).toEqual([60, 50]);
  await expect(credits(page)).toHaveCount(0);

  const at = { x: box.x + 80, y: box.y + 70 };
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -60);
  await page.keyboard.up('Control');
  await expect.poll(async () => (await positionOf(page)).a).toBeGreaterThan(moved.a);
  const nearer = (await take(page, 'Bo’s header').boundingBox())!;
  expect((at.x - nearer.x) / nearer.width).toBeCloseTo(20 / box.width, 1);

  await page.getByRole('button', { name: 'Show all' }).click();
  await expect.poll(async () => Math.abs((await positionOf(page)).a - start.a)).toBeLessThan(0.001);
});

test('two fingers zoom lined-up blocks, and an open page', async ({ page, baseURL }) => {
  await open(page, await makeDesign(baseURL!, TRIO));
  await page.getByRole('button', { name: /^Headers 3/ }).click();
  await page.waitForTimeout(700);
  const before = await positionOf(page);
  const pinch = () => wall(page).evaluate(stage => {
    const { left, top } = stage.getBoundingClientRect();
    const send = (type: string, pointerId: number, x: number, y: number) => stage.dispatchEvent(new PointerEvent(type, { pointerId, pointerType: 'touch', bubbles: true, button: 0, clientX: left + x, clientY: top + y }));
    send('pointerdown', 11, 300, 300);
    send('pointerdown', 12, 400, 300);
    send('pointermove', 12, 500, 300);
    send('pointerup', 12, 500, 300);
    send('pointerup', 11, 300, 300);
  });
  await pinch();
  expect((await positionOf(page)).a / before.a).toBeCloseTo(2, 1);
  await page.getByRole('button', { name: 'Posters' }).click();
  await unfold(page, 'Ada');
  await pinch();
  expect((await positionOf(page)).a).toBeCloseTo(2, 1);
  await expect(credits(page)).toHaveCount(0);
});

/** Points on visible blocks where a click would land on something else. */
const deadSpots = (page: Page) => page.evaluate(() => {
  // Blocks touch each other, so points on the very edge could belong to either.
  const EDGE = 2;
  const stage = document.querySelector('.wall-stage')!.getBoundingClientRect();
  const isCovered = (element: Element | null) => !element || !!element.closest('.zoom-buttons');
  return [...document.querySelectorAll<HTMLElement>('.piece:not(.away)')].flatMap(piece => {
    const { left, top, width, height } = piece.getBoundingClientRect();
    const spots = [0, 0.25, 0.5, 0.75, 1].flatMap(x => [0, 0.25, 0.5, 0.75, 1].map(y => [left + EDGE + (width - EDGE * 2) * x, top + EDGE + (height - EDGE * 2) * y] as const));
    return spots.filter(([x, y]) => x > stage.left && x < stage.right && y > stage.top && y < stage.bottom).filter(([x, y]) => {
      const hit = document.elementFromPoint(x, y);
      return !isCovered(hit) && hit?.closest('.piece') !== piece;
    }).map(() => piece.dataset.spot);
  });
});
/** Visible blocks that reach past the edge of the wall. */
const cutOff = (page: Page) => page.evaluate(() => {
  const stage = document.querySelector('.wall-stage')!.getBoundingClientRect();
  return [...document.querySelectorAll<HTMLElement>('.piece:not(.away)')].filter(piece => {
    const { left, top, right, bottom } = piece.getBoundingClientRect();
    return left < stage.left - 1 || top < stage.top - 1 || right > stage.right + 1 || bottom > stage.bottom + 1;
  }).map(({ dataset }) => dataset.spot);
});

test('twelve posters fit the screen, and each unfolds into a whole page with nothing cut off', async ({ page, baseURL }) => {
  await open(page, await makeDesign(baseURL!, TWELVE));
  await page.waitForTimeout(700);
  await expect(page.locator('.piece:not(.away)')).toHaveCount(12);
  expect(await cutOff(page)).toEqual([]);
  expect(await deadSpots(page)).toEqual([]);
  await noViolations(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // Clicking twice on a poster opens it. It never takes the block the poster turned into.
  await page.getByRole('button', { name: 'Open Dov’s page' }).dblclick();
  await expect(page.getByRole('heading', { level: 3, name: 'Dov' })).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(credits(page)).toHaveCount(0);
  await expect(page.locator('.piece.front:not(.away)')).toHaveCount(6);
  expect(await cutOff(page)).toEqual([]);
  expect(await deadSpots(page)).toEqual([]);
  await noViolations(page);

  await take(page, 'Dov’s header').click();
  await page.getByRole('button', { name: 'Next designer' }).click();
  await expect(page.getByRole('heading', { level: 3, name: 'Esme' })).toBeVisible();
  await page.getByRole('button', { name: 'All posters' }).click();
  // The poster stays on the wall after its header is taken.
  await expect(page.getByRole('button', { name: 'Open Dov’s page' })).toBeVisible();
  await expect(page.locator('.taken:visible')).toHaveCount(0);
});

test('blocks line up across twelve designers, and every visible part can be clicked', async ({ page, baseURL }) => {
  await open(page, await makeDesign(baseURL!, TWELVE));
  await page.getByRole('button', { name: /^Prices 11/ }).click();
  await expect(page.locator('.piece:not(.away)')).toHaveCount(11);
  await page.waitForTimeout(900);
  expect(await deadSpots(page)).toEqual([]);
  await take(page, 'Ada’s prices').click();
  await expect(credits(page)).toHaveText([/Prices\s*Ada/]);
  await noViolations(page);
});

test('the wall works with only a keyboard', async ({ page, baseURL, browserName }) => {
  await open(page, await makeDesign(baseURL!, TRIO));
  // Safari's own setting decides whether Tab reaches buttons, so there it needs Option as well.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  await wall(page).focus();
  await page.keyboard.press(tab);
  await expect(page.getByRole('button', { name: 'Open Ada’s page' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 3, name: 'Ada' })).toBeVisible();
  await page.waitForTimeout(1200);
  await page.keyboard.press('Enter');
  await expect(credits(page)).toHaveText([/Header\s*Ada/]);
  await expect(page.getByRole('button', { name: 'Put back Ada’s header' }).first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(credits(page)).toHaveCount(0);

  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('heading', { level: 3, name: 'Bo' })).toBeVisible();
  await page.keyboard.press('+');
  await expect.poll(async () => (await positionOf(page)).a).toBeGreaterThan(1.3);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open Bo’s page' })).toBeVisible();
  await expect.poll(async () => (await positionOf(page)).a).toBe(1);
});

test('with reduced motion, nothing flies or glides', async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, await makeDesign(baseURL!, TRIO));
  await page.evaluate(() => new MutationObserver(records => { if (records.some(({ addedNodes }) => [...addedNodes].some(node => (node as Element).classList?.contains('flying')))) document.title = 'flew'; }).observe(document.body, { childList: true }));
  await unfold(page, 'Ada');
  expect(await page.evaluate(() => document.querySelector('.world')!.getAnimations({ subtree: true }).length)).toBe(0);
  await take(page, 'Ada’s header').click();
  await expect(credits(page)).toHaveCount(1);
  await expect(page).not.toHaveTitle('flew');
  expect(await page.locator('.world').evaluate(element => getComputedStyle(element).transitionDuration)).toBe('0s');
});

test('picks made offline show at once and are sent when you’re back', async ({ page, context, browser, baseURL }) => {
  const address = await makeDesign(baseURL!, TRIO);
  const friend = await (await browser.newContext()).newPage();
  await open(friend, address);
  let isCut = false;
  let cut = () => {};
  await context.routeWebSocket(/\/socket$/, socket => {
    if (isCut) return void socket.close();
    socket.connectToServer();
    cut = () => void socket.close();
  });
  await open(page, address);
  await unfold(page, 'Ada');
  isCut = true;
  cut();
  await expect(page.getByRole('status')).toContainText('offline');
  await take(page, 'Ada’s header').click();
  await expect(credits(page)).toHaveCount(1);
  await expect(page.getByRole('status')).toHaveText('You’re offline. Your picks will be sent when you’re back.');
  await expect(credits(friend)).toHaveCount(0);
  isCut = false;
  await expect(credits(friend)).toHaveCount(1, { timeout: 15_000 });
});

test('on a phone you swipe between pages, line up blocks and tap to take them', async ({ browser, baseURL }) => {
  const page = await (await browser.newContext({ baseURL, viewport: { width: 375, height: 720 }, hasTouch: true })).newPage();
  await open(page, await makeDesign(baseURL!, TRIO));
  await expect(page.locator('.world')).toHaveCount(0);
  const pages = page.getByRole('list', { name: 'Designers’ pages' });
  await take(page, 'Ada’s header').tap();
  await expect(page.getByText('Ada’s header is on your page.')).toBeVisible();
  await pages.evaluate(list => list.scrollBy({ left: 353, behavior: 'instant' }));
  await expect(take(page, 'Bo’s header')).toBeInViewport();
  await page.getByRole('button', { name: /^Stories 3/ }).tap();
  await expect(pages.getByRole('listitem').filter({ has: page.locator('.block-story') })).toHaveCount(3);
  await take(page, 'Cleo’s story').tap();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await noViolations(page);
  await page.getByRole('button', { name: 'Your page (2)' }).tap();
  await expect(credits(page)).toHaveText([/Header\s*Ada/, /Story\s*Cleo/]);
  await noViolations(page);
  await page.getByRole('button', { name: 'Full size' }).tap();
  await page.getByRole('dialog', { name: 'Your page, full size' }).getByRole('button', { name: 'Back to the designers' }).tap();
  await page.getByRole('button', { name: 'Back to the designers' }).tap();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
