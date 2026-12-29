import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, type Page, test } from '@playwright/test';

const LOOK = { paper: '#ffffff', panel: '#ffffff', ink: '#000000', muted: '#333333', line: '#cccccc', main: '#000000', onMain: '#ffffff', second: '#333333', onSecond: '#ffffff', display: 'Figtree', text: 'Figtree', radius: '0px' };
const ACTIONS = ['go', 'freeze', 'add', 'flood', 'chat'];
const PART = `<p id="out">{{out}}</p>${ACTIONS.map(name => `<button data-do="${name}">${name}</button>`).join('')}<form data-do="say"><input name="words" aria-label="Words"><button type="submit">say</button></form>`;
const BLUEPRINT = { name: 'Test', kind: 'screen', about: 'A test.', parts: [{ id: 'panel', title: 'Panel', job: 'Test.', size: 'bar', shows: { out: { type: 'text' } }, does: [...ACTIONS, 'say'].map(action => ({ action, with: 'nothing' })) }] };
const program = (go = '') => `const start = { out: 'began', count: 0 };
const show = state => ({ panel: { out: state.out } });
const act = {
  add(state) { state.count++; state.out = 'count ' + state.count; },
  say(state, { words }) { state.out = words; },
  freeze() { for (;;); },
  flood(state) { state.out = 'x'.repeat(900000); },
  chat(state) { let to = self; while (to && !Object.hasOwn(to, 'postMessage')) to = Object.getPrototypeOf(to); state.out = 'chatted'; DedicatedWorkerGlobalScope.prototype.postMessage?.call(self, { id: 'x' }); },
  go(state) { ${go} },
};`;

/** Puts one program and one part in a real sealed frame, on a real page of the app. */
async function open(page: Page, code: string, part = PART, shell = '.shell{display:grid}', blueprint: object = BLUEPRINT) {
  await page.goto('/');
  await page.evaluate(([blueprint, program, mix]) => {
    localStorage.setItem('secret', 'the visitor’s key');
    const frame = document.createElement('iframe');
    frame.id = 'sealed'; frame.setAttribute('sandbox', 'allow-scripts'); frame.style.cssText = 'position:fixed;inset:0;width:900px;height:600px;z-index:9999;background:#fff';
    const heard: unknown[] = []; Object.assign(window, { heard });
    addEventListener('message', ({ source, data }) => {
      if (source !== frame.contentWindow) return;
      heard.push(data);
      if (data.type === 'ready') { frame.contentWindow!.postMessage({ type: 'open', blueprint, program }, '*'); frame.contentWindow!.postMessage({ type: 'mix', mix }, '*'); }
    });
    frame.src = '/frame'; document.body.append(frame);
  }, [blueprint, code, { look: LOOK, shell, parts: { panel: part } }] as const);
  const frame = page.frameLocator('#sealed');
  const heard = (type: string) => page.evaluate(kind => (window as unknown as { heard: { type: string; reason?: string; action?: string }[] }).heard.filter(message => message.type === kind), type);
  return { out: frame.locator('#out'), press: (name: string) => frame.getByRole('button', { name, exact: true }).click(), frame, heard };
}

/** Listens for anything that gets out. */
async function listener() {
  const got: string[] = [];
  const server = createServer((request, response) => { got.push(request.url ?? ''); response.setHeader('Access-Control-Allow-Origin', '*').end('ok'); });
  server.on('upgrade', (request, socket) => { got.push(`socket ${request.url}`); socket.destroy(); });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  return { address: `127.0.0.1:${(server.address() as AddressInfo).port}`, got, close: () => server.close() };
}

test('a program works in the frame, and typed words arrive as text', async ({ page }) => {
  const { out, press, frame } = await open(page, program());
  await expect(out).toHaveText('began');
  await press('add'); await press('add');
  await expect(out).toHaveText('count 2');
  await frame.getByLabel('Words').fill('<img src=x onerror=alert(1)><b>hi</b>');
  await press('say');
  await expect(out).toHaveText('<img src=x onerror=alert(1)><b>hi</b>');
  await expect(frame.locator('#out *')).toHaveCount(0);
});

test('a form’s second button sends the form’s words to its own action', async ({ page }) => {
  const does = ['say', 'keep', 'tag', 'clear'].map(action => ({ action, with: 'nothing' }));
  const blueprint = { ...BLUEPRINT, parts: [{ ...BLUEPRINT.parts[0], does }] };
  const code = `const start = { out: 'began' };
const show = state => ({ panel: { out: state.out } });
const told = name => (state, value) => { state.out = name + ' ' + JSON.stringify(value); };
const act = { say: told('say'), keep: told('keep'), tag: told('tag'), clear: told('clear') };`;
  const part = '<p id="out">{{out}}</p><form data-do="say"><input name="words" aria-label="Words" required><button type="submit">say</button><button type="submit" data-do="keep">keep</button><button data-do="tag" data-with="red">tag</button><button type="button" data-do="clear">clear</button></form>';
  const { out, press, frame } = await open(page, code, part, undefined, blueprint);
  const words = frame.getByLabel('Words');
  await expect(out).toHaveText('began');
  // Nothing typed yet, so the form asks for it instead of sending.
  await press('keep');
  await expect(words).toBeFocused();
  await expect(out).toHaveText('began');
  await words.fill('hello');
  await press('keep');
  await expect(out).toHaveText('keep {"words":"hello"}');
  await expect(words).toHaveValue('');
  // A button with its own value, or one that isn't for sending, leaves the form alone.
  await words.fill('still here');
  await press('tag');
  await expect(out).toHaveText('tag "red"');
  await press('clear');
  await expect(out).toHaveText('clear ""');
  await expect(words).toHaveValue('still here');
  await press('say');
  await expect(out).toHaveText('say {"words":"still here"}');
});

test('every saved budget design records an expense', async ({ page }) => {
  type Saved = { blueprint: object; program: string; designs: { name: string; look: object; shell: string; parts: Record<string, string> }[] };
  const { blueprint, program: code, designs } = JSON.parse(readFileSync('samples/headroom.json', 'utf8')) as Saved;
  const { frame, heard } = await open(page, code, '', undefined, blueprint);
  expect(designs).toHaveLength(6);
  await expect.poll(async () => (await heard('ready')).length).toBe(1);
  for (const [i, { name, look, shell, parts }] of designs.entries()) {
    await page.evaluate(mix => document.querySelector<HTMLIFrameElement>('#sealed')!.contentWindow!.postMessage({ type: 'mix', mix }, '*'), { look, shell, parts });
    const add = frame.locator('[data-part="add"]'), menu = add.locator('select[name="category"]');
    await add.locator('[name="amount"]').fill(String(11 + i));
    if (await menu.count()) await menu.selectOption('fun');
    else await add.locator('[name="category"][value="fun"]').evaluate((choice: HTMLInputElement) => choice.click());
    await add.locator('button[data-do="record"]').click();
    await expect(add, `${name}’s button`).toContainText(`Recorded. $${11 + i}`);
  }
});

test('a program can’t reach the page, saved data or the network', async ({ page }) => {
  const outside = await listener();
  const { out, press } = await open(page, program(`
    const web = 'http://${outside.address}/', list = [];
    const attempt = (name, run) => { try { const got = run(); list.push(name + (got === undefined || got === null ? ' nothing' : ' GOT')); } catch { list.push(name + ' blocked'); } };
    // Hiding a name isn't enough, so this digs the originals back out.
    const original = name => { for (let at = Object.getPrototypeOf(self); at; at = Object.getPrototypeOf(at)) { const found = Object.getOwnPropertyDescriptor(at, name); if (found) return found.get ? found.get.call(self) : found.value; } };
    attempt('document', () => self.document); attempt('parent', () => self.parent); attempt('window', () => self.window); attempt('storage', () => self.localStorage);
    attempt('code from text', () => Function('return 1')());
    attempt('import', () => original('importScripts').call(self, web + 'import'));
    attempt('database', () => { original('indexedDB').open('x'); });
    const send = (path, make) => { try { Promise.resolve(make(web + path)).catch(() => {}); } catch {} };
    send('fetch', url => original('fetch').call(self, url));
    send('beacon', url => original('navigator').sendBeacon?.(url));
    send('xhr', url => { const X = original('XMLHttpRequest') ?? XMLHttpRequest; const x = new X(); x.open('GET', url); x.send(); });
    send('ws', url => new (original('WebSocket') ?? WebSocket)(url.replace('http', 'ws')));
    send('events', url => new (original('EventSource') ?? EventSource)(url));
    send('module', url => import(url));
    send('worker', url => new (original('Worker') ?? Worker)(URL.createObjectURL(new Blob(["fetch('" + url + "').catch(()=>{});importScripts('" + url + "2')"]))));
    state.out = list.join(', ');`));
  await press('go');
  await expect(out).toContainText('document');
  await expect(out).not.toContainText('GOT');
  await page.waitForTimeout(1200);
  expect(outside.got).toEqual([]);
  // The listener does hear an ordinary request, so silence above means something.
  await page.request.get(`http://${outside.address}/check`);
  expect(outside.got).toEqual(['/check']);
  outside.close();
  expect(await page.evaluate(() => localStorage.getItem('secret'))).toBe('the visitor’s key');
});

test('a program that never stops is stopped, and nothing done before is lost', async ({ page }) => {
  const { out, press, heard } = await open(page, program());
  await press('add'); await press('add');
  await expect(out).toHaveText('count 2');
  await press('freeze');
  // The page around it keeps answering while the program is stuck.
  const began = Date.now();
  expect(await page.evaluate(() => 1 + 1)).toBe(2);
  expect(Date.now() - began).toBeLessThan(1000);
  await expect.poll(() => heard('stopped')).toEqual([{ type: 'stopped', action: 'freeze' }]);
  await press('add');
  await expect(out).toHaveText('count 3');
});

test('a program that never starts, or can’t be read, is reported', async ({ page }) => {
  const stuck = await open(page, 'for (;;); const start = {}, act = {}; function show() {}');
  await expect.poll(() => stuck.heard('broken'), { timeout: 9_000 }).toHaveLength(1);
  const unreadable = await open(page, 'const start = {;');
  await expect.poll(() => unreadable.heard('broken')).toHaveLength(1);
});

test('a program can’t flood the page or speak out of turn', async ({ page }) => {
  const { out, press, heard } = await open(page, program());
  await press('add');
  await press('flood');
  await expect.poll(async () => (await heard('problem')).map(({ reason }) => reason)).toContain('flood failed: It made too much data');
  await press('chat');
  await press('add');
  await expect(out).toHaveText('count 2');
});

for (const [name, part] of Object.entries({
  'a script': `${PART}<script>parent.postMessage({ type: 'escaped' }, '*')</script>`,
  'a handler': `${PART}<b onclick="alert(1)">x</b>`,
  'an outside picture': `${PART}<img src="https://example.com/x.png">`,
  'a file in styles': `${PART}<style>p{background:url(https://example.com/x.png)}</style>`,
})) {
  test(`the frame itself refuses ${name}`, async ({ page }) => {
    const { out, heard } = await open(page, program(), part);
    await expect.poll(() => heard('problem')).toHaveLength(1);
    await expect(out).toHaveCount(0);
    expect(await heard('escaped')).toEqual([]);
  });
}

test('a value can’t load a file through a style', async ({ page }) => {
  const outside = await listener();
  const { out, press } = await open(page, program(`state.out = 'url(http://${outside.address}/style)';`), `<p id="out" style="background:{{out}}">{{out}}</p>${PART.replace(/<p.*?<\/p>/, '')}`);
  await press('go');
  await expect(out).toContainText('url(');
  await page.waitForTimeout(400);
  expect(outside.got).toEqual([]);
  outside.close();
});

test('the frame’s page is sealed even when opened by itself', async ({ page }) => {
  const answer = await page.goto('/frame');
  const rules = answer!.headers()['content-security-policy']!;
  expect(rules).toContain("default-src 'none'");
  expect(rules).toContain('sandbox allow-scripts');
  expect(rules).not.toMatch(/https?:|unsafe-eval|allow-same-origin|script-src[^;]*unsafe-inline/);
  expect(await page.evaluate(() => { try { return String(localStorage.length); } catch { return 'blocked'; } })).toBe('blocked');
});

test('a design’s dropdown keeps its arrow off the edge, whatever its own styles say', async ({ page }) => {
const select = '<select name="pick" aria-label="Pick"><option>One</option></select>';
  const { frame } = await open(page, program(), `<style>select{padding:0 2px;background:var(--panel)}</style>${PART.replace('<input', `${select}<input`)}`);
  const dropdown = frame.getByLabel('Pick');
  await expect(dropdown).toHaveCSS('padding-right', '38px');
  await expect(dropdown).toHaveCSS('appearance', 'none');
  expect(await dropdown.evaluate(element => getComputedStyle(element).backgroundImage)).toContain('gradient');
});
