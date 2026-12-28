import { LIMITS } from '../limits';
import type { Blueprint, Checked, Field, Fields, Part } from './blueprint';
import { type Element, type Markup, type Node, readMarkup, Refused, type Text } from './markup';
import { shellProblems, styleProblems } from './styles';

/** The typefaces we carry ourselves, so a design never loads one from elsewhere. */
export const FONTS = ['Alegreya Sans', 'Bagel Fat One', 'Barlow', 'Dela Gothic One', 'DM Mono', 'Familjen Grotesk', 'Figtree', 'Gloock', 'Grenze', 'Grenze Gotisch', 'IBM Plex Sans', 'JetBrains Mono', 'Karla', 'League Gothic', 'Libre Caslon Display', 'Libre Franklin', 'Nunito Sans', 'Space Mono', 'Young Serif'] as const;
/** Where each typeface's package keeps its files. */
export const fontFolder = (name: FontName): string => name.toLowerCase().replaceAll(' ', '-');
export type FontName = (typeof FONTS)[number];
const COLORS = ['paper', 'panel', 'ink', 'muted', 'line', 'main', 'onMain', 'second', 'onSecond'] as const;
/** One designer's colors and type. Every part takes its own from these names, so any part can wear any look. */
export type Look = Record<(typeof COLORS)[number], string> & { display: FontName; text: FontName; radius: string };
/** What one designer made: a look, where the parts go, and the HTML of each part. */
export type Design = { look: Look; shell: string; parts: Record<string, string> };

const isFont = (value: unknown): value is FontName => FONTS.some(name => name === value);

export function readLook(raw: unknown): Checked<Look> {
  const given = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const reasons = [
    ...COLORS.filter(name => typeof given[name] !== 'string' || !/^#[0-9a-f]{6}$/i.test(given[name])).map(name => `The color ${name} must look like #1a2b3c`),
    ...(['display', 'text'] as const).filter(name => !isFont(given[name])).map(name => `The ${name} font isn’t one we carry`),
    ...(typeof given.radius === 'string' && /^\d{1,2}px$/.test(given.radius) ? [] : ['The corners must look like 8px']),
  ];
  return reasons.length ? { ok: false, reasons } : { ok: true, value: Object.fromEntries([...COLORS, 'display', 'text', 'radius'].map(name => [name, given[name]])) as Look };
}

type Scope = Fields;
function fieldAt(path: string, scope: Scope): Field | null {
  let fields: Fields | null = scope, found: Field | null = null;
  for (const step of path.split('.')) {
    found = fields && Object.hasOwn(fields, step) ? fields[step]! : null;
    // Only the name a repeat gives its item can be looked inside.
    fields = found?.type === 'list' && isItem(found) ? found.item : null;
  }
  return found;
}
/** Marks the name inside a repeat, so {{item.name}} works and {{items.name}} doesn't. */
const ITEMS = new WeakSet<Field>();
const isItem = (field: Field) => ITEMS.has(field);
const itemOf = (item: Fields): Field => { const field: Field = { type: 'list', item }; ITEMS.add(field); return field; };

function contractProblems(part: Part, partIds: readonly string[], nodes: Node[], isUnfinished: boolean): string[] {
  const reasons: string[] = [];
  const allowed = new Set(part.does.map(({ action }) => action)), used = new Set<string>();
  const checkText = (text: Text, scope: Scope) => {
    for (const piece of text) {
      if (typeof piece === 'string') continue;
      const field = fieldAt(piece.path, scope);
      if (!field) reasons.push(`an unknown blank, ${piece.path}`);
      else if (field.type === 'list') reasons.push(`a list printed as text, ${piece.path}`);
    }
  };
  const checkRule = (path: string, scope: Scope) => { if (!fieldAt(path, scope)) reasons.push(`an unknown condition, ${path}`); };
  const visit = (node: Node, outer: Scope): void => {
    if ('text' in node) return checkText(node.text, outer);
    let scope = outer;
    if (node.each) {
      const list = fieldAt(node.each.path, outer);
      if (list?.type !== 'list' || isItem(list)) return void reasons.push(`a repeat over something that isn’t a list, ${node.each.path}`);
      scope = { ...outer, [node.each.name]: itemOf(list.item) };
    }
    if (node.when) checkRule(node.when.path, scope);
    for (const { rule } of node.classes) checkRule(rule.path, scope);
    checkAttributes(node, scope);
    for (const child of node.children) visit(child, scope);
  };
  const checkAttributes = (node: Element, scope: Scope) => {
    for (const [name, text] of node.attributes) {
      checkText(text, scope);
      const plain = text.map(piece => (typeof piece === 'string' ? piece : '0')).join('');
      if (name === 'data-do') { used.add(plain); if (!allowed.has(plain)) reasons.push(`an unknown action, ${plain}`); }
      // A menu can take its links from a list. The frame ignores one that leads nowhere.
      if (name === 'data-go' && text.every(piece => typeof piece === 'string') && !partIds.includes(plain)) reasons.push(`a link to an unknown part, ${plain}`);
      if (name === 'style') reasons.push(...styleProblems(`a{${plain}}`));
      else if (node.svg && !['id', 'class', 'd', 'viewBox'].includes(name)) reasons.push(...styleProblems(`a{b:${plain}}`));
    }
  };
  for (const node of nodes) visit(node, part.shows);
  return isUnfinished ? reasons : [...reasons, ...[...allowed].filter(action => !used.has(action)).map(action => `no way to ${action}`)];
}

/** One part, read and checked against the blueprint. The frame draws from the same result. An unfinished one may still be missing buttons. */
export function readPart(blueprint: Blueprint, id: string, html: string, isUnfinished = false): Checked<Markup> {
  const part = blueprint.parts.find(candidate => candidate.id === id);
  if (!part) return { ok: false, reasons: [`There’s no part called ${id}`] };
  try {
    const markup = readMarkup(html);
    const reasons = [...new Set([...contractProblems(part, blueprint.parts.map(({ id: other }) => other), markup.nodes, isUnfinished), ...styleProblems(markup.css)])];
    return reasons.length ? { ok: false, reasons: reasons.map(reason => `${id} has ${reason}`) } : { ok: true, value: markup };
  } catch (error) {
    if (error instanceof Refused) return { ok: false, reasons: [`${id} has ${error.message}`] };
    throw error;
  }
}

export function readShell(blueprint: Blueprint, css: string): Checked<string> {
  const reasons = css.length > LIMITS.app.shellLength ? ['too many characters'] : shellProblems(css, blueprint.parts.map(({ id }) => id));
  return reasons.length ? { ok: false, reasons: reasons.map(reason => `The arrangement has ${reason}`) } : { ok: true, value: css };
}

/** Everything one designer sent. Every part has to be there and follow the blueprint. */
export function designProblems(blueprint: Blueprint, design: Design): string[] {
  const look = readLook(design.look), shell = readShell(blueprint, design.shell);
  return [
    ...(look.ok ? [] : look.reasons),
    ...(shell.ok ? [] : shell.reasons),
    ...blueprint.parts.flatMap(({ id }) => {
      const html = Object.hasOwn(design.parts, id) ? design.parts[id] : undefined;
      if (html === undefined) return [`${id} is missing`];
      const part = readPart(blueprint, id, html);
      return part.ok ? [] : part.reasons;
    }),
  ];
}
