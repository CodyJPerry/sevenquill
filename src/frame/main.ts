import { type Blueprint, type Part, programProblem, readBlueprint, readShown, type Shown } from '../shared/blueprint/blueprint';
import { readLook, readPart, readShell } from '../shared/blueprint/design';
import type { AppState, FromFrame, Mix, ToFrame, Typed } from '../shared/blueprint/frame-messages';
import type { Markup } from '../shared/blueprint/markup';
import { newestSelector, readUnfinishedPart, shapesOf } from '../shared/blueprint/unfinished';
import { draw, morph } from './draw';
import { type Outcome, Program } from './program';

/** The page inside the sealed frame. It checks everything again, runs the program in a worker, and draws what comes back. */
const PART_BASICS = '*,*::before,*::after{box-sizing:border-box}:host{display:block}button,input,select,textarea{font:inherit;color:inherit}button{cursor:pointer}ul,ol{list-style:none;margin:0;padding:0}h1,h2,h3,h4,p{margin:0}'
  // A browser's own dropdown arrow sits hard against the edge, whatever padding a designer chose. This one matches Sevenquill's, in the design's ink.
  + '@media not (forced-colors:active){select:not([multiple],[size]){appearance:none!important;padding-right:38px!important;text-overflow:ellipsis;background-image:conic-gradient(from -45deg at 50% 100%,currentColor 90deg,transparent 0)!important;background-position:right 14px center!important;background-size:12px 6px!important;background-repeat:no-repeat!important}}';

const shell = document.querySelector<HTMLElement>('.shell')!;
const arrangement = document.getElementById('arrangement')!;
const reported = new Set<string>();
/** A draft is what's drawn while its designer is still writing it. */
type Drawn = { host: HTMLElement; html: string; markup: Markup | null; draft: Markup | null };
const parts = new Map<string, Drawn>();
let blueprint: Blueprint | null = null, program: Program | null = null;
let state: AppState | null = null, shown: Shown | null = null;

/** Where a part will be, drawn as plain shapes in its designer's colors until they start on it. */
const PLACE_STYLES = ':host{display:block}div.place{box-sizing:border-box;min-height:180px;height:100%;padding:24px;border:2px solid var(--line);border-radius:var(--radius);display:flex;flex-direction:column;gap:14px}b{font:400 28px/1.1 var(--display);color:var(--muted)}i{display:block;height:12px;width:55%;border-radius:6px;background:var(--line);opacity:.45}i.number{height:38px;width:120px}i.row{width:100%;height:30px;opacity:.28}';
function keepPlace(host: HTMLElement, { title, shows }: Part) {
  const styles = document.createElement('style'), box = document.createElement('div'), name = document.createElement('b');
  styles.textContent = PLACE_STYLES;
  name.textContent = title;
  box.className = 'place';
  box.append(name, ...shapesOf(shows).flatMap(shape => (shape === 'rows' ? ['row', 'row', 'row'] : [shape])).map(shape => Object.assign(document.createElement('i'), { className: shape })));
  host.shadowRoot!.replaceChildren(styles, box);
}

/** Under an unfinished design: plain, and easy for any rule of the designer's to override. Each new style eases in. */
const DRAFT_BASICS = ':where(button,input,select){min-height:40px;padding:6px 14px;border:1px solid var(--line);border-radius:var(--radius);background:transparent}:where(:host>*){padding:20px}:where(svg){max-width:100%;max-height:160px;fill:var(--line)}';
const DRAFT_MOTION = '*{transition:color .5s,background-color .5s,border-color .5s,border-radius .5s,padding .5s,margin .5s,font-size .5s,gap .5s,width .5s,height .5s,opacity .5s,transform .5s}';
const isStill = matchMedia('(prefers-reduced-motion: reduce)');
const quill = document.querySelector<SVGElement>('.quill')!;
const seen = new WeakSet<Element>();

/** The quill goes to whatever was written last: a new element, or else what the newest style is about. */
function followWriting(host: HTMLElement, css: string) {
  const root = host.shadowRoot!;
  const fresh = [...root.querySelectorAll(':not(style)')].filter(element => !seen.has(element));
  const starts = fresh.filter(element => !element.parentElement || seen.has(element.parentElement));
  for (const element of fresh) seen.add(element);
  if (!isStill.matches) starts.forEach((element, i) => element.animate([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }], { duration: 500, delay: Math.min(i, 8) * 55, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
  let target = fresh.at(-1) ?? null;
  if (!target) { const selector = newestSelector(css); try { target = selector ? root.querySelector(selector) : null; } catch { target = null; } }
  const { left, top, width, height } = (target ?? host).getBoundingClientRect();
  quill.style.transform = `translate(${left + scrollX + Math.min(width * 0.7, 420)}px,${top + scrollY + Math.min(height, 260)}px)`;
  quill.style.opacity = '1';
}
function showDoing(part: unknown, step: unknown, text: unknown) {
  for (const [id, drawn] of parts) {
    const isHere = id === part, { host } = drawn;
    host.toggleAttribute('data-checking', isHere && step === 'checking');
    host.toggleAttribute('data-fixing', isHere && step === 'fixing');
    if (!isHere || step !== 'drawing' || drawn.markup || !blueprint || !shown) continue;
    // A piece that breaks a rule, or can't be read yet, just isn't shown. The last good one stays.
    const read = readUnfinishedPart(blueprint, id, String(text));
    if (!read.ok || !read.value.nodes.length) continue;
    if (!drawn.draft) host.shadowRoot!.replaceChildren();
    drawn.draft = read.value;
    renderPart(id, drawn);
    followWriting(host, read.value.css);
  }
  if (step !== 'drawing') quill.style.opacity = '0';
}

const tell = (message: FromFrame) => parent.postMessage(message, '*');
const report = (reason: string) => { if (!reported.has(reason) && reported.size < 50) { reported.add(reason); tell({ type: 'problem', reason }); } };

function render() {
  for (const [id, part] of parts) renderPart(id, part);
}
function renderPart(id: string, { host, markup, draft }: Drawn) {
  const drawing = markup ?? draft;
  if (!drawing || !shown) return;
  const page = draw(drawing.nodes, shown[id] as unknown as Shown);
  const styles = document.createElement('style');
  styles.textContent = PART_BASICS + (markup ? '' : DRAFT_BASICS + (isStill.matches ? '' : DRAFT_MOTION)) + drawing.css;
  page.prepend(styles);
  morph(host.shadowRoot!, page);
  fillIn(id);
}

type Named = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
/** Words someone hasn't sent yet belong to the app, not to one design of it. */
const typed = new Map<string, Typed>();
const namedIn = (id: string) => [...(parts.get(id)?.host.shadowRoot!.querySelectorAll<Named>('[name]') ?? [])];
function fillIn(id: string) {
  const words = typed.get(id);
  if (!words) return;
  for (const field of namedIn(id)) {
    if (!Object.hasOwn(words, field.name) || field === (field.getRootNode() as ShadowRoot).activeElement) continue;
    const value = words[field.name]!;
    if (field instanceof HTMLInputElement && field.type === 'radio') field.checked = field.value === value;
    else if (field.value !== value) field.value = value;
  }
}
function hearTyping({ target }: Event, id: string) {
  const field = target as Named;
  if (!field.name || field.type === 'checkbox') return;
  typed.set(id, { ...typed.get(id), [field.name]: field.value });
  tell({ type: 'typed', part: id, fields: typed.get(id)! });
}
/** Words typed into another version of this app. */
function takeTyping(id: string, words: Typed) {
  const before = typed.get(id) ?? {};
  for (const form of new Set(namedIn(id).filter(({ name }) => Object.hasOwn(before, name) && !Object.hasOwn(words, name)).map(({ form }) => form))) form?.reset();
  typed.set(id, words);
  fillIn(id);
}

/** Answers once the fonts are in and the page has been laid out with them. */
async function settle() {
  const styles = getComputedStyle(document.documentElement);
  await Promise.allSettled(['--display', '--text'].map(name => document.fonts.load(`20px ${styles.getPropertyValue(name)}`)));
  void shell.offsetHeight;
  setTimeout(() => tell({ type: 'settled' }), 40);
}

function accept(outcome: Outcome, action: string | null): boolean {
  if ('stopped' in outcome) {
    tell(state === null ? { type: 'broken', reason: 'The program never started' } : { type: 'stopped', action: action ?? 'show' });
    return false;
  }
  if ('failed' in outcome) {
    if (state === null) tell({ type: 'broken', reason: outcome.failed });
    else report(`${action ?? 'show'} failed: ${outcome.failed}`);
    return false;
  }
  const given = (typeof outcome.shown === 'object' && outcome.shown !== null ? outcome.shown : {}) as Record<string, unknown>;
  state = outcome.state;
  shown = Object.fromEntries(blueprint!.parts.map(({ id, shows }) => [id, readShown(shows, given[id], id, report)])) as unknown as Shown;
  render();
  return true;
}

async function act(action: string, value: string | Record<string, string>) {
  if (program && accept(await program.run(() => ({ state, action, value })), action)) tell({ type: 'state', state: state! });
}

function press(event: Event) {
  const target = event.target as Element;
  const go = target.closest('[data-go]')?.getAttribute('data-go');
  const place = go ? parts.get(go)?.host : null;
  if (place) tell({ type: 'go', top: Math.max(0, place.getBoundingClientRect().top + scrollY) });
  const button = target.closest('[data-do]:not(form), button');
  const action = button?.getAttribute('data-do');
  // A form can have a second button with its own action, such as "Record it" beside "Check it". Either one sends the form's fields.
  const isSending = button instanceof HTMLButtonElement && button.type === 'submit' && !button.hasAttribute('data-with');
  const form = isSending ? button.closest<HTMLFormElement>(action ? 'form' : 'form[data-do]') : null;
  if (form) { event.preventDefault(); return send(form, action ?? undefined); }
  if (action) void act(action, button!.getAttribute('data-with') ?? '');
}
function pressEnter(event: KeyboardEvent) {
  const field = event.target;
  const form = event.key === 'Enter' && field instanceof HTMLInputElement ? field.closest<HTMLFormElement>('form[data-do]') : null;
  if (form) { event.preventDefault(); send(form); }
}
/** The frame isn't allowed to submit forms, so sending one is just another action. */
function send(form: HTMLFormElement, action = form.getAttribute('data-do')!) {
  if (!form.reportValidity()) return;
  const fields = [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('[name]')].filter(field => !(field instanceof HTMLInputElement && ['checkbox', 'radio'].includes(field.type)) || field.checked);
  const value = Object.fromEntries(fields.map(field => [field.name, field.value]));
  form.reset();
  const id = ((form.getRootNode() as ShadowRoot).host as HTMLElement).dataset.part!;
  if (typed.delete(id)) tell({ type: 'typed', part: id, fields: {} });
  void act(action, value);
}

function hostFor(id: string, title: string): HTMLElement {
  const host = document.createElement('section');
  host.setAttribute('data-part', id);
  host.setAttribute('aria-label', title);
  const root = host.attachShadow({ mode: 'open' });
  root.addEventListener('click', press);
  root.addEventListener('keydown', event => pressEnter(event as KeyboardEvent));
  root.addEventListener('input', event => hearTyping(event, id));
  root.addEventListener('submit', event => event.preventDefault());
  return host;
}

function wear({ look, shell: placing, parts: given, isBuilding }: Mix) {
  if (!blueprint) return;
  const checkedLook = readLook(look), checkedShell = readShell(blueprint, placing);
  if (checkedLook.ok) {
    const { display, text, ...rest } = checkedLook.value;
    for (const [name, value] of Object.entries(rest)) document.documentElement.style.setProperty(`--${name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}`, value);
    document.documentElement.style.setProperty('--display', `"${display}", sans-serif`);
    document.documentElement.style.setProperty('--text', `"${text}", sans-serif`);
  } else checkedLook.reasons.forEach(report);
  if (checkedShell.ok) arrangement.textContent = checkedShell.value;
  else checkedShell.reasons.forEach(report);

  for (const part of blueprint.parts) {
    const { id, title } = part;
    const html = Object.hasOwn(given, id) ? String(given[id]) : '';
    const kept = parts.get(id);
    if (kept?.html === html && !(kept.html === '' && !isBuilding)) continue;
    const checked = html ? readPart(blueprint, id, html) : null;
    if (checked && !checked.ok) checked.reasons.forEach(report);
    const host = kept?.host ?? hostFor(id, title);
    // A finished part takes over from its own draft, so what people watched being made never blinks.
    const wasDraft = !!kept?.draft && !!checked?.ok;
    if (!wasDraft) host.shadowRoot!.replaceChildren();
    if (!kept) { shell.append(host); layoutWatch.observe(host); }
    parts.set(id, { host, html, markup: checked?.ok ? checked.value : null, draft: null });
    if (isBuilding && !html) keepPlace(host, part);
    else if (wasDraft && !isStill.matches) host.animate([{ boxShadow: '0 0 0 6px var(--main)' }, { boxShadow: '0 0 0 0 transparent' }], { duration: 900, easing: 'ease-out' });
    else if (isBuilding && !isStill.matches) host.animate([{ opacity: 0, transform: 'translateY(18px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.2,.8,.3,1)' });
  }
  render();
}

function open(rawBlueprint: unknown, code: unknown) {
  if (blueprint) return;
  const read = readBlueprint(rawBlueprint), problem = programProblem(code);
  if (!read.ok || problem) return tell({ type: 'broken', reason: problem ?? (read.ok ? '' : read.reasons.join('. ')) });
  blueprint = read.value;
  program = new Program(code as string);
  void show(null);
}
const show = async (next: AppState | null) => { if (program) accept(await program.run(() => ({ state: next, action: null, value: '' })), null); };

addEventListener('message', ({ source, data }: MessageEvent<ToFrame>) => {
  if (source !== parent || typeof data !== 'object' || data === null) return;
  if (data.type === 'open') open(data.blueprint, data.program);
  if (data.type === 'mix') wear(data.mix);
  if (data.type === 'state' && data.state !== state) void show(data.state);
  if (data.type === 'reset') void show(null).then(() => { if (state !== null) tell({ type: 'state', state }); });
  if (data.type === 'typed') takeTyping(data.part, data.fields);
  if (data.type === 'settle') void settle();
  if (data.type === 'doing') showDoing(data.part, data.step, data.text);
  if (data.type === 'sample') tell({ type: 'sample', shown: JSON.stringify(shown) });
  if (data.type === 'font') document.fonts.add(new FontFace(data.name, data.file, { weight: data.weight }));
});
/** A part can move without the page changing size, so both are watched. */
const layoutWatch = new ResizeObserver(() => {
  tell({ type: 'height', height: shell.offsetHeight });
  const places = [...parts].map(([part, { host }]) => {
    // Where it will rest, not where it is: a part may still be sliding in.
    let x = 0, y = 0;
    for (let at: Element | null = host; at instanceof HTMLElement; at = at.offsetParent) { x += at.offsetLeft; y += at.offsetTop; }
    return { part, x, y, width: host.offsetWidth, height: host.offsetHeight };
  });
  tell({ type: 'places', places });
});
layoutWatch.observe(shell);
tell({ type: 'ready' });
