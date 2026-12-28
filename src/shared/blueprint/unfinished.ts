import type { Blueprint, Checked, PartSize } from './blueprint';
import { readPart } from './design';
import type { Markup } from './markup';

/**
 * Makes sense of work that's still being written, so people can watch it take shape.
 * It only ever closes what's open. The result goes through the same rules as finished work.
 */

/** What a part will hold, before anyone has decided how it looks. */
export type Shape = 'number' | 'line' | 'rows';
export type SketchPart = { id: string; title: string; size: PartSize; shapes: Shape[]; actions: { name: string; isWritten: boolean }[] };
/** `inked` is how many of the shapes have been filled in. The program's starting data comes before its buttons, and fills them one by one. */
export type Sketch = { name: string; parts: SketchPart[]; isProgramStarted: boolean; inked: number };

const MOST_SHAPES = 5, MOST_ACTIONS = 4, LETTERS_PER_SHAPE = 160;
const SIZES: readonly unknown[] = ['narrow', 'wide', 'bar', 'full'] satisfies PartSize[];
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export function shapesOf(shows: unknown): Shape[] {
  const kinds = isObject(shows) ? Object.values(shows).flatMap((field): Shape[] => {
    const type = isObject(field) ? field.type : null;
    return type === 'list' ? ['rows'] : type === 'number' ? ['number'] : type === 'text' ? ['line'] : [];
  }) : [];
  // One list is enough to show there is one, and it goes last, where lists usually are.
  return [...kinds.filter(kind => kind !== 'rows').slice(0, MOST_SHAPES - 1), ...(kinds.includes('rows') ? ['rows' as const] : [])];
}

/** Closes JSON that stops partway, keeping every value that was finished. */
function closeJson(text: string): unknown {
  const open: string[] = [];
  let isText = false, end = 0, closers = '';
  for (let at = 0; at < text.length; at++) {
    const letter = text[at]!;
    if (isText) { if (letter === '\\') at++; else if (letter === '"') isText = false; continue; }
    if (letter === '"') isText = true;
    else if (letter === '{' || letter === '[') { open.push(letter === '{' ? '}' : ']'); end = at + 1; closers = open.toReversed().join(''); }
    else if (letter === '}' || letter === ']') { open.pop(); end = at + 1; closers = open.toReversed().join(''); }
    else if (letter === ',') { end = at; closers = open.toReversed().join(''); }
  }
  try { return JSON.parse(text.slice(0, end) + closers); } catch { return null; }
}

/** The plan so far: the parts that have been named, and which of their actions have code. */
export function readSketch(writing: string): Sketch {
  const [, plan = '', program] = /=== *blueprint\s*([\s\S]*?)(?:=== *program([\s\S]*))?$/.exec(writing) ?? [];
  const read = closeJson(plan.slice(Math.max(0, plan.indexOf('{'))));
  const raw = isObject(read) ? read : {};
  const actsAt = program?.search(/\bact\s*=/) ?? -1, code = actsAt < 0 ? '' : program!.slice(actsAt);
  const parts = (Array.isArray(raw.parts) ? raw.parts : []).flatMap((part: unknown): SketchPart[] => {
    if (!isObject(part) || typeof part.id !== 'string' || typeof part.title !== 'string') return [];
    const names = (Array.isArray(part.does) ? part.does : []).flatMap((step: unknown) => (isObject(step) && typeof step.action === 'string' && /^\w+$/.test(step.action) ? [step.action] : []));
    return [{
      id: part.id, title: part.title, size: SIZES.includes(part.size) ? (part.size as PartSize) : raw.kind === 'site' ? 'full' : 'wide', shapes: shapesOf(part.shows),
      actions: names.slice(0, MOST_ACTIONS).map(name => ({ name, isWritten: new RegExp(`\\b${name}\\s*[(:]`).test(code) })),
    }];
  });
  return { name: typeof raw.name === 'string' ? raw.name : '', parts: parts.filter(({ id }, i) => parts.findIndex(other => other.id === id) === i), isProgramStarted: program !== undefined, inked: actsAt < 0 ? Math.floor((program?.length ?? 0) / LETTERS_PER_SHAPE) : Infinity };
}

export const sketchOf = ({ name, parts }: Blueprint): Sketch => ({
  name, isProgramStarted: true, inked: Infinity, parts: parts.map(({ id, title, size, shows, does }) => ({ id, title, size, shapes: shapesOf(shows), actions: does.slice(0, MOST_ACTIONS).map(({ action }) => ({ name: action, isWritten: true })) })),
});

const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g;
const NEVER_CLOSED = new Set(['input', 'br', 'hr', 'wbr']);
const count = (text: string, letter: string) => text.split(letter).length - 1;

/** Drops the piece being typed right now, then closes every element and style rule that's still open. */
export function closeMarkup(html: string): string {
  const style = html.lastIndexOf('<style>');
  if (style >= 0 && !html.includes('</style>', style)) {
    const written = html.slice(style + '<style>'.length), css = written.slice(0, written.lastIndexOf('}') + 1);
    return `${html.slice(0, style)}<style>${css}${'}'.repeat(Math.max(0, count(css, '{') - count(css, '}')))}</style>`;
  }
  const open: string[] = [];
  let end = 0;
  for (const { 0: tag, 1: isClosing, 2: name, 3: rest, index } of html.matchAll(TAG)) {
    end = index + tag.length;
    if (isClosing) open.pop();
    else if (!NEVER_CLOSED.has(name!) && !rest!.endsWith('/')) open.push(name!);
  }
  return html.slice(0, end) + open.toReversed().map(name => `</${name}>`).join('');
}

/** An unfinished part as far as it goes. It must follow every rule, except that it may not have all its buttons yet. */
export const readUnfinishedPart = (blueprint: Blueprint, id: string, html: string): Checked<Markup> => readPart(blueprint, id, closeMarkup(html), true);

/** What the newest finished style rule is about, so someone watching can be shown where. */
export function newestSelector(css: string): string | null {
  const rules = [...css.matchAll(/([^{}]+)\{[^{}]*\}/g)];
  const selector = rules.at(-1)?.[1]?.trim() ?? '';
  return !selector || selector.startsWith('@') || /^(?:from|to|\d)/.test(selector) ? null : selector.replace(/:(?:hover|focus-visible|focus|active|disabled|checked)|::[\w-]+/g, '');
}
