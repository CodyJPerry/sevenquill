import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Browser, Page } from '@playwright/test';
import type { Checked, Part, PartSize } from '../src/shared/blueprint/blueprint';
import type { AppPlan } from '../src/shared/blueprint/changes';
import { type FontName, fontFolder, type Look } from '../src/shared/blueprint/design';
import type { ToFrame } from '../src/shared/blueprint/frame-messages';
import { LIMITS } from '../src/shared/limits';
import { findProblems } from './find-problems';
import type { Sample } from './plan';

/** Every width a part could be given. The smallest is a phone. */
const WIDTHS: Record<PartSize, number[]> = { bar: [358, 760, 1000, 1256], narrow: [240, 280, 320, 358], wide: [358, 560, 740, 900], full: [390, 820, 1280] };
const ONE_COLUMN = '.shell{display:grid;grid-template-columns:minmax(0,1fr)}';
const PLAIN: Look = { paper: '#ffffff', panel: '#ffffff', ink: '#000000', muted: '#333333', line: '#777777', main: '#000000', onMain: '#ffffff', second: '#333333', onSecond: '#ffffff', display: 'Figtree', text: 'Figtree', radius: '0px' };
/** More tabs than this and they slow each other down. */
const TABS = 8;
const OPEN_MS = 15_000;
const ANSWER_MS = LIMITS.app.answerMs + 1_000;
const HEIGHT = 800;

type Heard = { type: string; reason?: string; shown?: string };
type FrameWindow = Window & { heard: Heard[] };

export type Asked = { plan: AppPlan; part: Part; html: string; looks: Look[]; signal?: AbortSignal };

/** A hidden browser that opens designs in the site's own sealed frame, so what's measured is what people will see. An AI's program only ever runs in there. */
export class Measurer {
  private browser: Promise<Browser> | null = null;
  private free = TABS;
  private readonly waiting: (() => void)[] = [];
  private readonly fonts = new Map<FontName, { weight: string; file: string }[]>();

  constructor(private readonly site: string) {}

  /** Starts the program and tries every action once. Says what each part is given, or what's wrong. */
  tryPlan = (plan: AppPlan): Promise<Checked<Sample>> => this.withTab(async page => {
    const parts = Object.fromEntries(plan.blueprint.parts.map(({ id, does }) => [id, `<p>x</p>${does.map(({ action }) => `<button data-do="${action}">x</button>`).join('')}`]));
    await this.open(page, plan, []);
    await tell(page, { type: 'mix', mix: { look: PLAIN, shell: ONE_COLUMN, parts } });
    await startOver(page);
    const sample = await ask(page, { type: 'sample' }, 'sample');
    for (const { id, does } of plan.blueprint.parts) for (const { action } of does) await press(page, id, action);
    const reasons = (await heard(page)).flatMap(({ type, reason }) => (type === 'broken' || type === 'problem') && reason && !isAboutTheTrial(reason) ? [reason] : []);
    return reasons.length || !sample?.shown ? { ok: false, reasons: reasons.length ? reasons : ['The program gave nothing to show'] } : { ok: true, value: sample.shown };
  });

  /** Draws one part alone in each look it could be given, its designer's first, at every width, and again after each action. */
  checkPart = ({ plan, part, html, looks, signal }: Asked): Promise<string[]> => this.withTab(async page => {
    const problems = new Map<string, string>();
    const note = (found: string[], when: string) => { for (const what of found) { const key = what.replace(/ \([^)]*\)$/, ''); if (!problems.has(key)) problems.set(key, `${what} ${when}`); } };
    await this.open(page, plan, looks);
    for (const [i, look] of looks.entries()) {
      await tell(page, { type: 'mix', mix: { look, shell: ONE_COLUMN, parts: { [part.id]: html } } });
      const where = i ? ` in ${look.display} and ${look.text}, with a teammate’s colors` : '';
      for (const width of WIDTHS[part.size]) {
        signal?.throwIfAborted();
        await page.setViewportSize({ width, height: HEIGHT });
        await startOver(page);
        note(await measure(page), `at ${width}px wide${where}`);
        for (const { action } of part.does) {
          await press(page, part.id, action);
          note(await measure(page), `at ${width}px wide, after ${action}${where}`);
        }
      }
    }
    const refused = (await heard(page)).flatMap(({ type, reason }) => (type === 'broken' && reason ? [reason] : []));
    if (refused.length) throw new Error(refused[0]);
    return [...problems.values()];
  });

  async close() {
    const { browser } = this;
    this.browser = null;
    await browser?.then(open => open.close(), () => undefined);
  }

  private async withTab<Result>(job: (page: Page) => Promise<Result>): Promise<Result> {
    if (this.free > 0) this.free--;
    else await new Promise<void>(resolve => this.waiting.push(resolve));
    let page: Page | null = null;
    try {
      page = await (await this.start()).newPage({ viewport: { width: 1280, height: HEIGHT }, reducedMotion: 'reduce' });
      return await job(page);
    } finally {
      await page?.close().catch(() => undefined);
      const next = this.waiting.shift();
      if (next) next();
      else this.free++;
    }
  }

  private start(): Promise<Browser> {
    this.browser ??= import('@playwright/test').then(({ chromium }) => chromium.launch()).then(browser => {
      browser.on('disconnected', () => { this.browser = null; });
      return browser;
    });
    this.browser.catch(() => { this.browser = null; });
    return this.browser;
  }

  private async open(page: Page, plan: AppPlan, looks: Look[]) {
    const address = `${this.site}/frame`;
    // The frame allows nothing out by itself. This is a second lock, on the browser's side.
    await page.route('**/*', route => (route.request().url() === address ? route.continue() : route.abort()));
    await page.addInitScript(() => {
      const list: Heard[] = [];
      Object.assign(window, { heard: list });
      addEventListener('message', ({ data }) => { if (data?.type === 'problem' || data?.type === 'broken') list.push(data); });
    });
    const answer = await page.goto(address, { timeout: OPEN_MS });
    if (!answer?.ok() || !answer.headers()['content-security-policy']?.includes('sandbox allow-scripts')) throw new Error(`${this.site} has no sealed frame.`);
    const fonts = [...new Set(looks.flatMap(({ display, text }) => [display, text]))].flatMap(name => this.fontFiles(name).map(font => ({ name, ...font })));
    await page.evaluate(files => { for (const { name, weight, file } of files) postMessage({ type: 'font', name, weight, file: Uint8Array.from(atob(file), letter => letter.charCodeAt(0)).buffer }, '*'); }, fonts);
    await tell(page, { type: 'open', ...plan });
  }

  /** The same files the site hands its own frames. */
  private fontFiles(name: FontName) {
    const known = this.fonts.get(name);
    if (known) return known;
    const folder = join(dirname(createRequire(import.meta.url).resolve(`@fontsource/${fontFolder(name)}/package.json`)), 'files');
    const files = readdirSync(folder).flatMap(file => {
      const weight = new RegExp(`^${fontFolder(name)}-latin-(400|500|600|700)-normal\\.woff2$`).exec(file)?.[1];
      return weight ? [{ weight, file: readFileSync(join(folder, file)).toString('base64') }] : [];
    });
    this.fonts.set(name, files);
    return files;
  }
}

/** The trial presses buttons with nothing in them, so only a missing action counts against the program. */
const isAboutTheTrial = (reason: string) => / failed: /.test(reason) && !/There is no action called/.test(reason);

/** Opened by itself, the frame's page is its own parent, so it takes messages from here. */
const tell = (page: Page, message: ToFrame) => page.evaluate(sent => postMessage(sent, '*'), message);
const heard = (page: Page) => page.evaluate(() => (window as unknown as FrameWindow).heard);

/** Sends a message and waits for an answer of one kind, or for word that there won't be one. */
const ask = (page: Page, message: ToFrame, kind: string) => page.evaluate(([sent, wanted, limit]) => new Promise<Heard | null>(resolve => {
  const finish = (answer: Heard | null) => { clearTimeout(timer); removeEventListener('message', listen); resolve(answer); };
  const listen = ({ data }: MessageEvent<Heard>) => { if (data?.type === wanted && data !== sent && (wanted !== 'sample' || data.shown !== undefined)) finish(data); if (data?.type === 'broken') finish(null); };
  const timer = setTimeout(() => finish(null), limit);
  addEventListener('message', listen);
  postMessage(sent, '*');
}), [message, kind, LIMITS.app.startMs + ANSWER_MS] as const);

const startOver = (page: Page) => ask(page, { type: 'reset' }, 'state');
const measure = async (page: Page) => { await page.evaluate(() => document.fonts.ready.then(() => undefined)); return page.evaluate(findProblems); };

/** Uses one action the way a person would, filling in any form first. Waits until the app has answered. */
const press = (page: Page, part: string, action: string) => page.evaluate(([id, name, limit]) => new Promise<void>(resolve => {
  const target = document.querySelector(`[data-part="${id}"]`)?.shadowRoot?.querySelector<HTMLElement>(`[data-do="${name}"]`);
  if (!target) return resolve();
  const finish = () => { clearTimeout(timer); removeEventListener('message', listen); resolve(); };
  const listen = ({ data }: MessageEvent<Heard>) => { if (['state', 'stopped', 'problem', 'broken'].includes(data?.type)) finish(); };
  // An action that failed the same way before isn't reported twice.
  const timer = setTimeout(finish, limit);
  addEventListener('message', listen);
  if (target.nodeName !== 'FORM') return target.click();
  for (const field of target.querySelectorAll<HTMLInputElement>('input[name],textarea[name]')) if (!field.value) field.value = field.type === 'number' ? field.max || '12' : 'A fairly long line of typing to test with';
  const send = target.querySelector<HTMLElement>('button:not([type=button]),input[type=submit]');
  if (send) send.click();
  else finish();
}), [part, action, 400] as const);
