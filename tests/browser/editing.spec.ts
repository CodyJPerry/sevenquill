import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { lineLength } from '../../src/shared/limits';
import { ORIGINAL } from '../../src/shared/page';
import { join, retitle, startPage, title } from './helpers';

const COMPUTER = { viewport: { width: 1360, height: 850 } };
const PHONE = { viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true };

const line = (page: Page, key: string) => page.locator(`[data-line="${key}"]`);
const tool = (page: Page, name: string) => page.getByRole('toolbar').getByRole('button', { name, exact: true });
const status = (page: Page) => page.getByRole('status');
/** Section names from top to bottom, as they appear on screen. */
const sections = (page: Page) =>
  page.locator('[data-section]').evaluateAll(all =>
    all.map(one => ({ name: one.getAttribute('aria-label')!, y: Number(/translateY\((.+?)px\)/.exec((one as HTMLElement).style.transform)![1]) })).sort((a, b) => a.y - b.y).map(one => one.name));

async function open(browser: Browser, options: BrowserContextOptions, name = 'Ana') {
  return join(browser, await startPage(browser), name, options);
}

for (const [device, options, use] of [
  ['a mouse on a computer', COMPUTER, 'click'],
  ['touch on a phone', PHONE, 'tap'],
] as const) {
  test(`every edit works with ${device}`, async ({ browser }) => {
    const page = await open(browser, options);
    await line(page, 'quote.by')[use]();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('Marta');
    await tool(page, 'Up')[use]();
    await expect.poll(() => sections(page)).toEqual(['Header', 'Visitor quote', 'Stalls', 'Getting there']);
    await expect(line(page, 'quote.by'), 'moving a section keeps the line open').toBeFocused();
    await line(page, 'stalls.title')[use]();
    await expect(line(page, 'quote.by'), 'leaving a line keeps it').toHaveText('Marta');

    await tool(page, 'Down')[use]();
    await expect.poll(() => sections(page)).toEqual(['Header', 'Visitor quote', 'Getting there', 'Stalls']);
    await tool(page, 'Remove')[use]();
    await expect.poll(() => sections(page)).toEqual(['Header', 'Visitor quote', 'Getting there']);

    await title(page)[use]();
    await tool(page, 'Make it night')[use]();
    await expect(page.locator('.header')).toHaveClass(/night/);
    await tool(page, 'Add a note')[use]();
    await page.keyboard.type('Dress warmly');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('textbox', { name: 'Note, heading' })).toHaveText('Dress warmly');
    await expect.poll(() => sections(page)).toEqual(['Header', 'Note', 'Visitor quote', 'Getting there']);
    await expect(page.locator('.tools')).toBeInViewport({ ratio: 1 });
  });
}

test('every edit works with only a keyboard', async ({ browser }) => {
  const page = await open(browser, COMPUTER);
  const keys = async (...all: string[]) => { for (const key of all) await page.keyboard.press(key); };
  const focused = (name: string | RegExp) => expect(page.locator(':focus')).toHaveAccessibleName(name);

  await title(page).focus();
  await page.keyboard.type('zzz');
  await keys('Escape');
  await expect(title(page), 'Escape cancels').toHaveText('Winter Market');
  await keys('Tab');
  await focused('Header, text');
  await keys('ControlOrMeta+a');
  await page.keyboard.type('Bring a coat.');
  await keys('Enter', 'Tab');
  await expect(line(page, 'header.body'), 'Enter keeps').toHaveText('Bring a coat.');
  await focused('Header, button');

  await keys('Tab');
  await focused('Make it night');
  await keys('Enter', 'ArrowRight');
  await expect(page.locator('.header')).toHaveClass(/night/);
  await focused('Add a note');
  await keys('Enter');
  await focused('Note, heading');
  await page.keyboard.type('Dress warmly');
  await keys('Tab', 'Tab');
  await focused('Up');
  await keys('ArrowRight', 'Enter');
  await expect.poll(() => sections(page)).toEqual(['Header', 'Stalls', 'Note', 'Visitor quote', 'Getting there']);
  await focused('Down');
  await keys('ArrowRight', 'Enter');
  await expect.poll(() => sections(page)).toEqual(['Header', 'Stalls', 'Visitor quote', 'Getting there']);
  await focused('Up');
  await expect(page.getByRole('toolbar')).toHaveAccessibleName('Stalls tools');
  await keys('Tab');
  await focused('Visitor quote, words');
  await keys('Shift+Tab');
  await focused('Stalls, third stall’s description');
});

test('text stays plain and inside its limit', async ({ browser }) => {
  const page = await open(browser, { ...COMPUTER, permissions: ['clipboard-read', 'clipboard-write'] });
  const paste = async (text: string, html?: string) => {
    await page.evaluate(([plain, rich]) => navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([plain!], { type: 'text/plain' }), ...(rich && { 'text/html': new Blob([rich], { type: 'text/html' }) }) })]), [text, html]);
    await title(page).click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('ControlOrMeta+v');
  };
  await paste('Bold\nand loud', '<b style="color:red">Bold</b><br>and loud');
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText('Bold and loud');
  expect(await title(page).innerHTML()).toBe('Bold and loud');

  await paste('x'.repeat(300));
  await expect(title(page)).toHaveText('x'.repeat(40));
  await expect(status(page)).toContainText('shortened to fit');
  await page.keyboard.type('y');
  await expect(title(page)).toHaveText('x'.repeat(40));
  await expect(status(page)).toContainText('40 characters');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(title(page), 'undo still works').not.toHaveText('x'.repeat(40));
  await page.keyboard.press('Escape');
  await expect(title(page)).toHaveText('Bold and loud');
});

test('someone else never erases what you are typing', async ({ browser }) => {
  const link = await startPage(browser);
  const ana = await join(browser, link, 'Ana', COMPUTER);
  const ben = await join(browser, link, 'Ben', COMPUTER);
  await line(ben, 'quote.by').click();
  await ben.keyboard.press('ControlOrMeta+a');
  await ben.keyboard.type('Half ');

  await test.step('while they move the section', async () => {
    await line(ana, 'quote.text').click();
    await tool(ana, 'Up').click();
    await expect.poll(() => sections(ben)).toEqual(['Header', 'Visitor quote', 'Stalls', 'Getting there']);
    await expect(line(ben, 'quote.by')).toBeFocused();
    await ben.keyboard.type('typed');
    await expect(line(ben, 'quote.by')).toHaveText('Half typed');
  });

  await test.step('while they remove the section', async () => {
    await tool(ana, 'Remove').click();
    await expect.poll(() => sections(ben)).toEqual(['Header', 'Stalls', 'Getting there']);
    await expect(status(ben)).toContainText('Your words are kept on your layer');
    await expect(ben.getByRole('region', { name: 'Your layer' })).toContainText('Wrote “Half typed”');
    await ben.getByRole('switch', { name: 'Show Ana’s layer' }).click();
    await expect(line(ben, 'quote.by')).toHaveText('Half typed');
  });
});

test('the page says who wrote what', async ({ browser }) => {
  const link = await startPage(browser);
  const ana = await join(browser, link, 'Ana', COMPUTER);
  const ben = await join(browser, link, 'Ben', COMPUTER);
  await title(ben).click();
  await expect(ben.getByRole('toolbar')).toContainText('From the original page');
  await ben.keyboard.press('Escape');
  await retitle(ana, 'One');
  await expect(title(ben)).toHaveText('One');
  await title(ben).click();
  await expect(ben.getByRole('toolbar')).toContainText('Ana’s words, over 1 earlier version');
  await ben.keyboard.press('Escape');
  await retitle(ben, 'Two');
  await expect(ben.getByRole('toolbar')).toContainText('Your words, over 2 earlier versions');

  const stroke = () => title(ben).evaluate(element => getComputedStyle(element, '::after').content);
  expect(await stroke()).not.toBe('none');
  await ben.getByLabel('Underline who wrote what').uncheck();
  expect(await stroke()).toBe('none');
});

for (const [size, options] of [['1360 pixels wide', COMPUTER], ['375 pixels wide', PHONE]] as const) {
  test(`nothing is cut off at ${size}, even with every line full`, async ({ browser }) => {
    test.setTimeout(60_000);
    const page = await open(browser, options);
    const problems = async () => {
      const { violations } = await new AxeBuilder({ page }).analyze();
      return violations.map(({ id, nodes }) => `${id}: ${nodes.map(node => node.target).join(', ')}`);
    };
    expect(await problems()).toEqual([]);

    const words = 'Wandering makers warm many hands with modest woollen gloves and mugs of cider at every market';
    for (const { id, kind, fields } of ORIGINAL) {
      for (const field of Object.keys(fields).filter(name => name !== 'scene')) {
        await line(page, `${id}.${field}`).focus();
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.type(words.slice(0, lineLength(kind, field)).trim());
        await page.keyboard.press('Enter');
      }
    }
    await title(page).focus();
    await tool(page, 'Add a note').click();
    await page.keyboard.type(words.slice(0, 40).trim());
    await page.keyboard.press('Tab');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(words.slice(0, 64).trim());
    await page.keyboard.press('Enter');
    await expect.poll(() => sections(page)).toHaveLength(5);
    await page.waitForTimeout(700);

    const outside = await page.locator('[data-line]').evaluateAll(lines => lines.filter(element => {
      const box = element.getBoundingClientRect();
      const section = element.closest('[data-section]')!.getBoundingClientRect();
      return box.bottom > section.bottom - 8 || box.right > section.right + 1 || box.left < section.left - 1;
    }).map(element => (element as HTMLElement).dataset.line));
    expect(outside).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(await problems()).toEqual([]);
    await page.screenshot({ path: test.info().outputPath('full.png'), fullPage: true });
  });
}
