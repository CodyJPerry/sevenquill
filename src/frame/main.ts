import { type Blueprint, programProblem, readBlueprint, readShown, type Shown } from '../shared/blueprint/blueprint';
import { readLook, readPart, readShell } from '../shared/blueprint/design';
import type { AppState, FromFrame, Mix, ToFrame } from '../shared/blueprint/frame-messages';
import type { Markup } from '../shared/blueprint/markup';
import { draw, morph } from './draw';
import { type Outcome, Program } from './program';

/** The page inside the sealed frame. It checks everything again, runs the program in a worker, and draws what comes back. */
const PART_BASICS = '*,*::before,*::after{box-sizing:border-box}:host{display:block}button,input,select,textarea{font:inherit;color:inherit}button{cursor:pointer}ul,ol{list-style:none;margin:0;padding:0}h1,h2,h3,h4,p{margin:0}';

const shell = document.querySelector<HTMLElement>('.shell')!;
const arrangement = document.getElementById('arrangement')!;
const reported = new Set<string>();
const parts = new Map<string, { host: HTMLElement; html: string; markup: Markup | null }>();
let blueprint: Blueprint | null = null, program: Program | null = null;
let state: AppState | null = null, shown: Shown | null = null;

/** Where a part will be, while its designer is still writing it. The writing is only ever shown as text. */
const PLACE_STYLES = ':host{display:block}div{box-sizing:border-box;min-height:180px;height:100%;padding:20px;border:2px dashed var(--line);border-radius:var(--radius);color:var(--muted);display:flex;flex-direction:column;gap:12px}b{font:400 26px/1.1 var(--display);color:var(--ink)}pre{margin:0;flex:1;font:13px/1.5 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere;max-height:240px;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end}:host([data-drawing]) pre::after{content:"";width:9px;height:17px;background:var(--main)}';
function keepPlace(host: HTMLElement, title: string) {
  const styles = document.createElement('style'), box = document.createElement('div'), name = document.createElement('b'), writing = document.createElement('pre');
  styles.textContent = PLACE_STYLES;
  name.textContent = title;
  box.append(name, writing);
  host.shadowRoot!.replaceChildren(styles, box);
}
function showDoing(part: unknown, step: unknown, text: unknown) {
  for (const [id, { host, markup }] of parts) {
    const isHere = id === part;
    if (isHere && !markup && step === 'drawing') { const writing = host.shadowRoot!.querySelector('pre'); if (writing) writing.textContent = String(text); }
    host.toggleAttribute('data-drawing', isHere && step === 'drawing');
    host.toggleAttribute('data-checking', isHere && step === 'checking');
    host.toggleAttribute('data-fixing', isHere && step === 'fixing');
  }
}

const tell = (message: FromFrame) => parent.postMessage(message, '*');
const report = (reason: string) => { if (!reported.has(reason) && reported.size < 50) { reported.add(reason); tell({ type: 'problem', reason }); } };

function render() {
  if (!blueprint || !shown) return;
  for (const { id } of blueprint.parts) {
    const part = parts.get(id);
    if (!part?.markup) continue;
    const page = draw(part.markup.nodes, shown[id] as unknown as Shown);
    const styles = document.createElement('style');
    styles.textContent = PART_BASICS + part.markup.css;
    page.prepend(styles);
    morph(part.host.shadowRoot!, page);
  }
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
  if (action) return void act(action, button!.getAttribute('data-with') ?? '');
  const form = button?.closest<HTMLFormElement>('form[data-do]');
  if (form && (button as HTMLButtonElement).type === 'submit') { event.preventDefault(); send(form); }
}
function pressEnter(event: KeyboardEvent) {
  const field = event.target;
  const form = event.key === 'Enter' && field instanceof HTMLInputElement ? field.closest<HTMLFormElement>('form[data-do]') : null;
  if (form) { event.preventDefault(); send(form); }
}
/** The frame isn't allowed to submit forms, so sending one is just another action. */
function send(form: HTMLFormElement) {
  if (!form.reportValidity()) return;
  const fields = [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('[name]')].filter(field => !(field instanceof HTMLInputElement && ['checkbox', 'radio'].includes(field.type)) || field.checked);
  const value = Object.fromEntries(fields.map(field => [field.name, field.value]));
  form.reset();
  void act(form.getAttribute('data-do')!, value);
}

function hostFor(id: string, title: string): HTMLElement {
  const host = document.createElement('section');
  host.setAttribute('data-part', id);
  host.setAttribute('aria-label', title);
  const root = host.attachShadow({ mode: 'open' });
  root.addEventListener('click', press);
  root.addEventListener('keydown', event => pressEnter(event as KeyboardEvent));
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

  for (const { id, title } of blueprint.parts) {
    const html = Object.hasOwn(given, id) ? String(given[id]) : '';
    const kept = parts.get(id);
    if (kept?.html === html && !(kept.html === '' && !isBuilding)) continue;
    const checked = html ? readPart(blueprint, id, html) : null;
    if (checked && !checked.ok) checked.reasons.forEach(report);
    const host = kept?.host ?? hostFor(id, title);
    host.shadowRoot!.replaceChildren();
    if (!kept) shell.append(host);
    parts.set(id, { host, html, markup: checked?.ok ? checked.value : null });
    if (isBuilding && !html) keepPlace(host, title);
    else if (isBuilding && !matchMedia('(prefers-reduced-motion: reduce)').matches) host.animate([{ opacity: 0, transform: 'translateY(18px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.2,.8,.3,1)' });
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
  if (data.type === 'doing') showDoing(data.part, data.step, data.text);
  if (data.type === 'sample') tell({ type: 'sample', shown: JSON.stringify(shown) });
  if (data.type === 'font') document.fonts.add(new FontFace(data.name, data.file, { weight: data.weight }));
});
new ResizeObserver(() => tell({ type: 'height', height: shell.offsetHeight })).observe(shell);
tell({ type: 'ready' });
