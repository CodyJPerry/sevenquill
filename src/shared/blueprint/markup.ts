import { LIMITS } from '../limits';

/**
 * Reads a designer's HTML into a small tree, and refuses anything it doesn't know.
 * The server checks this tree and the sealed frame draws from it, so nothing can mean one thing to the check and another to the browser.
 */
export type Text = (string | { path: string })[];
export type Rule = { path: string; not: boolean };
export type Element = { tag: string; svg: boolean; attributes: [string, Text][]; each?: { name: string; path: string }; when?: Rule; classes: { names: string[]; rule: Rule }[]; children: Node[] };
export type Node = Element | { text: Text };
export type Markup = { nodes: Node[]; css: string };

export class Refused extends Error {}

const words = (list: string) => new Set(list.split(' '));
const HTML_TAGS = words('div span p h1 h2 h3 h4 h5 h6 ul ol li dl dt dd section article header footer main nav aside figure figcaption table caption thead tbody tfoot tr th td button form label input select option optgroup textarea fieldset legend output progress meter strong b em i small s u sub sup mark code pre kbd samp q blockquote abbr time br hr wbr details summary del ins');
const SVG_TAGS = words('svg g path circle rect line polyline polygon ellipse text tspan defs linearGradient radialGradient stop clipPath mask pattern');
const VOID_TAGS = words('input br hr wbr');
const HTML_ATTRIBUTES = words('class id title role lang dir hidden tabindex style type name value placeholder for min max step low high optimum maxlength minlength required checked selected disabled readonly rows cols autocomplete inputmode multiple colspan rowspan scope open datetime label spellcheck');
const SVG_ATTRIBUTES = words('viewBox preserveAspectRatio width height x y x1 y1 x2 y2 cx cy r rx ry fx fy d points pathLength transform fill fill-opacity fill-rule clip-rule stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-opacity stroke-miterlimit opacity offset stop-color stop-opacity gradientUnits gradientTransform spreadMethod patternUnits patternTransform clipPathUnits maskUnits clip-path mask text-anchor dominant-baseline dx dy vector-effect focusable');
const INPUT_TYPES = words('text number radio checkbox range search');
const BUTTON_TYPES = words('button submit');
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', middot: '·', times: '×', rarr: '→', larr: '←', uarr: '↑', darr: '↓', check: '✓', hellip: '…', bull: '•', deg: '°', minus: '−', divide: '÷', plusmn: '±', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', copy: '©' };

const PATH = '[a-zA-Z][a-zA-Z0-9]*(?:\\.[a-zA-Z][a-zA-Z0-9]*)*';
const EACH = new RegExp(`^\\s*([a-zA-Z][a-zA-Z0-9]*)\\s+in\\s+(${PATH})\\s*$`);
const RULE = new RegExp(`^\\s*(!?)\\s*(${PATH})\\s*$`);
const BLANK = new RegExp(`^\\s*(${PATH})\\s*$`);
const ATTRIBUTE = /\s+([a-zA-Z][\w:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/y;
const TAG_NAME = /[a-zA-Z][a-zA-Z0-9]*/y;

function decode(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/gi, (all, decimal?: string, hex?: string, name?: string) => {
    if (name) { const found = Object.hasOwn(ENTITIES, name) ? ENTITIES[name] : undefined; if (!found) throw new Refused(`the symbol ${all}`); return found; }
    const code = decimal ? Number(decimal) : parseInt(hex!, 16);
    if (code < 32 || code > 0x10ffff) throw new Refused(`the symbol ${all}`);
    return String.fromCodePoint(code);
  });
}

/** Splits text at its {{blanks}}. */
export function readText(raw: string): Text {
  return raw.split(/(\{\{[^{}]*\}\})/).filter(Boolean).map(piece => {
    if (!piece.startsWith('{{')) {
      if (piece.includes('{{')) throw new Refused('a blank that isn’t closed');
      return decode(piece);
    }
    const path = BLANK.exec(piece.slice(2, -2))?.[1];
    if (!path) throw new Refused(`the blank ${piece.slice(0, 60)}`);
    return { path };
  });
}

function readRule(raw: string): Rule {
  const match = RULE.exec(raw);
  if (!match) throw new Refused(`the condition ${raw.slice(0, 60)}`);
  return { path: match[2]!, not: match[1] === '!' };
}

function readAttribute(element: Element, name: string, raw: string): void {
  if (element.attributes.some(([taken]) => taken === name)) throw new Refused(`${name} twice on one element`);
  if (name === 'data-each') {
    const match = EACH.exec(raw);
    if (!match) throw new Refused(`the repeat ${raw.slice(0, 60)}`);
    element.each = { name: match[1]!, path: match[2]! };
  } else if (name === 'data-if') element.when = readRule(raw);
  else if (name === 'data-class') {
    for (const pair of raw.split(';').filter(piece => piece.trim())) {
      const [names, rule] = pair.split(':');
      const list = names!.trim().split(/\s+/);
      if (!rule || !list.every(item => /^[\w-]+$/.test(item))) throw new Refused(`the class rule ${pair.trim().slice(0, 60)}`);
      element.classes.push({ names: list, rule: readRule(rule) });
    }
  } else {
    const isKnown = /^aria-[a-z]+$/.test(name) || (/^data-[a-z-]+$/.test(name) && name !== 'data-part') || (element.svg ? SVG_ATTRIBUTES.has(name) || name === 'class' || name === 'id' || name === 'style' || name === 'role' : HTML_ATTRIBUTES.has(name));
    if (!isKnown) throw new Refused(`the attribute ${name}`);
    const isPlain = !raw.includes('{{');
    if (name === 'type' && !(isPlain && (element.tag === 'button' ? BUTTON_TYPES : INPUT_TYPES).has(raw))) throw new Refused(`the type ${raw.slice(0, 40)}`);
    if (name === 'data-do' && !isPlain) throw new Refused('a blank inside data-do');
    element.attributes.push([name, readText(raw)]);
  }
}

export function readMarkup(html: string): Markup {
  if (html.length > LIMITS.app.partLength) throw new Refused(`more than ${LIMITS.app.partLength} characters`);
  const root: Element = { tag: '', svg: false, attributes: [], classes: [], children: [] };
  const open = [root];
  let css = '', at = 0;

  while (at < html.length) {
    const inside = open.at(-1)!;
    if (html[at] !== '<') {
      const end = html.indexOf('<', at);
      const text = html.slice(at, end < 0 ? undefined : end);
      inside.children.push({ text: readText(text) });
      at += text.length;
    } else if (html.startsWith('<!--', at)) {
      const end = html.indexOf('-->', at + 4);
      if (end < 0) throw new Refused('a comment that isn’t closed');
      at = end + 3;
    } else if (html.startsWith('</', at)) {
      const closing = `</${inside.tag}>`;
      if (inside === root || !html.startsWith(closing, at)) throw new Refused(`${html.slice(at, at + 20).split('>')[0]}> in the wrong place`);
      open.pop();
      at += closing.length;
    } else {
      TAG_NAME.lastIndex = at + 1;
      const tag = TAG_NAME.exec(html)?.[0];
      if (!tag) throw new Refused('a < that doesn’t start an element');
      at = TAG_NAME.lastIndex;
      if (tag === 'style') {
        const end = html.indexOf('</style>', at);
        if (inside !== root || html[at] !== '>' || end < 0) throw new Refused('a style block in the wrong place');
        css += `${html.slice(at + 1, end)}\n`;
        at = end + '</style>'.length;
        continue;
      }
      const isSvg = inside.svg || tag === 'svg';
      if (!(isSvg ? SVG_TAGS : HTML_TAGS).has(tag)) throw new Refused(`the element ${tag}`);
      const element: Element = { tag, svg: isSvg, attributes: [], classes: [], children: [] };
      for (;;) {
        ATTRIBUTE.lastIndex = at;
        const match = ATTRIBUTE.exec(html);
        if (!match) break;
        at = ATTRIBUTE.lastIndex;
        readAttribute(element, match[1]!, match[2] ?? match[3] ?? '');
      }
      const end = /\s*(\/?)>/y;
      end.lastIndex = at;
      const match = end.exec(html);
      if (!match) throw new Refused(`something unreadable inside ${tag}`);
      at = end.lastIndex;
      inside.children.push(element);
      if (VOID_TAGS.has(tag) || (match[1] && isSvg)) continue;
      if (match[1]) throw new Refused(`${tag} closing itself`);
      open.push(element);
      if (open.length > LIMITS.app.depth) throw new Refused('elements nested too deeply');
    }
  }
  if (open.length > 1) throw new Refused(`${open.at(-1)!.tag} that isn’t closed`);
  return { nodes: root.children, css };
}
