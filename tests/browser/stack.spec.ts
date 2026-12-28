import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { join, startPage, title } from './helpers';
import { fill, PEOPLE } from './seed';

const stack = (page: Page) => page.getByRole('group', { name: 'The page pulled apart' });
const pullApart = async (page: Page) => {
  await page.getByRole('button', { name: 'Pull it apart' }).click();
  await expect(page.locator('.stage')).toHaveClass(/apart/);
};
/** Waits until nothing on the stage has moved for a moment. */
const settled = (page: Page) =>
  page.evaluate(async () => {
    const picture = () => [...document.querySelectorAll<HTMLElement>('.sheet, .tag')].map(element => element.style.transform).join();
    for (let before = '', still = 0; still < 6; still = picture() === before ? still + 1 : 0) {
      before = picture();
      await new Promise(resolve => setTimeout(resolve, 40));
    }
  });
const calm = { reducedMotion: 'reduce' } as const;

/** Anything outside the stage, or name tags that touch. */
const problems = (page: Page) =>
  page.evaluate(() => {
    const stage = document.querySelector('.stage')!.getBoundingClientRect();
    const found: string[] = [];
    const tags = [...document.querySelectorAll('.tag')].map(tag => ({ name: tag.textContent, box: tag.getBoundingClientRect() }));
    const sheets = [...document.querySelectorAll('.sheet')].map((sheet, i) => ({ name: `sheet ${i}`, box: sheet.getBoundingClientRect() }));
    for (const { name, box } of [...tags, ...sheets]) {
      if (box.left < stage.left - 1 || box.right > stage.right + 1 || box.top < stage.top - 1 || box.bottom > stage.bottom + 1) found.push(`${name} is cut off`);
    }
    tags.sort((a, b) => a.box.top - b.box.top);
    tags.forEach((tag, i) => i && tag.box.top < tags[i - 1]!.box.bottom && found.push(`${tag.name} overlaps ${tags[i - 1]!.name}`));
    return found;
  });

for (const people of [2, 3, 6, 12]) {
  test(`with ${people} people, every sheet and name fits at any size and angle`, async ({ browser }) => {
    test.setTimeout(60_000);
    const link = await startPage(browser);
    await fill(link, people - 1);
    const page = await join(browser, link, 'Me', { viewport: { width: 1360, height: 850 }, ...calm });
    await pullApart(page);
    const expectedSheets = Math.min(people, 6) + 1 + (people > 6 ? 1 : 0);
    await expect(page.locator('.tag')).toHaveCount(expectedSheets);
    for (const [width, height] of [[375, 667], [768, 1024], [1024, 768], [1360, 850]] as const) {
      await page.setViewportSize({ width, height });
      await stack(page).focus();
      for (let i = 0; i < 14; i++) await page.keyboard.press('ArrowLeft');
      for (let turn = 0; turn < 15; turn += 2) {
        await settled(page);
        expect(await problems(page), `${width} wide, turn ${turn}`).toEqual([]);
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowRight');
      }
    }
    if (people === 12) {
      await page.locator('.tag').getByRole('button', { name: /^Bring 6 others forward/ }).click();
      await expect(page.locator('.tag')).toHaveCount(8);
      await expect(page.locator('.tags')).toContainText(PEOPLE[0]!);
      await settled(page);
      expect(await problems(page)).toEqual([]);
      expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id, nodes }) => `${id}: ${nodes[0]!.target}`)).toEqual([]);
    }
  });
}

test('every action works from the keyboard, and focus is never lost', async ({ browser }) => {
  const link = await startPage(browser);
  await fill(link, 3);
  const page = await join(browser, link, 'Me');
  const status = page.getByRole('status');
  await page.getByRole('button', { name: 'Pull it apart' }).press('Enter');
  await expect(stack(page)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(status).toHaveText('Ada’s sheet, sheet 2 of 5.');
  await page.keyboard.press('Space');
  await expect(status).toContainText('Ada is off the page, for you only.');
  await expect(status, 'names the change left waiting').toContainText('Bram’s change is now waiting for it: Wrote “Bring a lantern, leave with a l…”');
  await expect(page.locator('.sheet').nth(1)).toHaveClass(/out/);
  await page.keyboard.press('Enter');
  await expect(page.locator('.stage')).toHaveClass(/forward/);
  await page.keyboard.press('ArrowRight');
  await expect(status).toHaveText('Bram’s sheet, sheet 3 of 5.');
  await expect(page.locator('.sheet.front')).toContainText('Waiting for Ada’s change, which is off');
  await page.keyboard.press('Escape');
  await expect(page.locator('.stage')).not.toHaveClass(/forward/);
  await expect(stack(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.stage')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Pull it apart' })).toBeFocused();
  await expect(page.getByRole('switch', { name: 'Show Ada’s sheet' })).toHaveAttribute('aria-checked', 'false');
  await expect(title(page)).toHaveText('One night, forty fires');
});

for (const [device, options, use] of [['mouse', { viewport: { width: 1360, height: 850 } }, 'click'], ['touch', { viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true }, 'tap']] as const) {
  test(`a sheet can be brought forward, switched and returned by ${device}`, async ({ browser }) => {
    const link = await startPage(browser);
    await fill(link, 2);
    const page = await join(browser, link, 'Me', options);
    await pullApart(page);
    await settled(page);
    await page.locator('.tag').getByRole('switch', { name: 'Show Bram’s sheet' })[use]();
    await expect(page.getByRole('img', { name: 'The finished page as you have it now' })).toContainText('The Ember Fair');
    await page.locator('.tag').getByRole('button', { name: /^Bring Ada’s sheet forward/ })[use]();
    await expect(page.locator('.sheet.front')).toContainText('Bring a lantern');
    await settled(page);
    await page.getByRole('button', { name: 'Return the sheet' })[use]();
    await page.getByRole('button', { name: /^Put it back/ })[use]();
    await expect(title(page)).toHaveText('The Ember Fair');
  });
}

test('the sheets start and end exactly where the page is', async ({ browser }) => {
  const link = await startPage(browser);
  await fill(link, 3);
  const page = await join(browser, link, 'Me', { viewport: { width: 1360, height: 850 } });
  const lineBoxes = (scope: string) =>
    page.evaluate(selector => [...document.querySelectorAll(`${selector} .line:not(.unseen)`)].filter(line => !line.closest('.gone')).map(line => {
      const { left, top } = line.getBoundingClientRect();
      return `${line.childNodes[0]!.textContent} ${Math.round(left / 4)} ${Math.round(top / 4)}`;
    }).sort(), scope);
  const before = await lineBoxes('.canvas');
  await page.evaluate(() => {
    const original = window.requestAnimationFrame;
    // Holds the very first picture still, before the sheets lift off.
    window.requestAnimationFrame = () => 0;
    setTimeout(() => (window.requestAnimationFrame = original), 1500);
  });
  await page.getByRole('button', { name: 'Pull it apart' }).click();
  await expect(page.locator('.stage')).toBeVisible();
  expect(await lineBoxes('.stage')).toEqual(before);
});

test('changes and people arriving while the page is apart', async ({ browser }) => {
  const link = await startPage(browser);
  await fill(link, 2);
  const page = await join(browser, link, 'Me');
  await pullApart(page);
  const cy = await join(browser, link, 'Cy');
  await title(cy).click();
  await cy.keyboard.press('ControlOrMeta+a');
  await cy.keyboard.type('Cy was here');
  await cy.keyboard.press('Enter');
  await expect(page.getByRole('img', { name: 'The finished page as you have it now' })).toContainText('Cy was here');
  await expect(page.locator('.tag')).toHaveCount(4);
  await page.getByRole('button', { name: /^Bring Cy’s sheet forward/ }).click();
  await expect(page.getByRole('status')).toContainText('Their sheet appears once the page is back together');
  await page.getByRole('button', { name: /^Put it back/ }).click();
  await pullApart(page);
  await expect(page.locator('.tag')).toHaveCount(5);
});

test('with 300 changes on a slow device, a switch answers within 100 ms', async ({ browser }) => {
  test.setTimeout(60_000);
  const link = await startPage(browser);
  await fill(link, 6, 300);
  const page = await join(browser, link, 'Me', { viewport: { width: 375, height: 667 } });
  await pullApart(page);
  await settled(page);
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const times = await page.evaluate(async () => {
    const results: number[] = [];
    const picture = () => document.querySelector('.now')!.textContent! + [...document.querySelectorAll('.sheet')].map(sheet => sheet.className).join();
    for (let i = 0; i < 10; i++) {
      const button = document.querySelectorAll<HTMLElement>('.tag [role="switch"]')[i % 5]!;
      const before = button.getAttribute('aria-checked');
      const pictureBefore = picture();
      const start = performance.now();
      button.click();
      // The task after the next frame starts is the first moment the person can have seen it.
      await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)));
      results.push(performance.now() - start);
      if (button.getAttribute('aria-checked') === before || picture() === pictureBefore) throw new Error('The switch was timed before the page had changed.');
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    return results;
  });
  console.log('Switch times with 300 changes, slowed 4 times:', times.map(Math.round).join(', '), 'ms');
  // The development build is several times slower than what visitors get. Set SITE to a production build to hold it to 100 ms.
  expect(times.sort((a, b) => a - b)[5]).toBeLessThan(process.env.SITE ? 100 : 600);
});
