import type { Shown } from '../shared/blueprint/blueprint';
import type { Element as Drawing, Node as DrawingNode, Rule, Text } from '../shared/blueprint/markup';
import { LIMITS } from '../shared/limits';

const SVG = 'http://www.w3.org/2000/svg';
/** In HTML these are on whenever they're present, even as "false". With a blank inside, they follow the value. */
const SWITCHES = new Set(['checked', 'selected', 'disabled', 'required', 'readonly', 'hidden', 'open', 'multiple']);

const valueAt = (path: string, scope: Shown): unknown => path.split('.').reduce<unknown>((value, step) => (typeof value === 'object' && value !== null && Object.hasOwn(value, step) ? (value as Shown)[step] : undefined), scope);
const isTrue = ({ path, not }: Rule, scope: Shown) => { const value = valueAt(path, scope); return (Array.isArray(value) ? value.length > 0 : !!value) !== not; };
const fill = (text: Text, scope: Shown) => text.map(piece => (typeof piece === 'string' ? piece : String(valueAt(piece.path, scope) ?? ''))).join('');

/** Turns a checked drawing into elements. Nothing here reads HTML, so a value can never become an element. */
export function draw(nodes: DrawingNode[], shown: Shown): DocumentFragment {
  let left = LIMITS.app.drawnPerPart;
  const add = (node: DrawingNode, scope: Shown, into: ParentNode) => {
    if (left <= 0) return;
    if ('text' in node) { left--; into.append(fill(node.text, scope)); return; }
    if (!node.each) return addOne(node, scope, into);
    const list = valueAt(node.each.path, scope);
    if (Array.isArray(list)) for (const item of list) addOne(node, { ...scope, [node.each.name]: item }, into);
  };
  const addOne = (node: Drawing, scope: Shown, into: ParentNode) => {
    if (left-- <= 0 || (node.when && !isTrue(node.when, scope))) return;
    const element = node.svg ? document.createElementNS(SVG, node.tag) : document.createElement(node.tag);
    for (const [name, text] of node.attributes) {
      const [first] = text;
      if (SWITCHES.has(name) && text.length === 1 && typeof first === 'object') { if (isTrue({ path: first.path, not: false }, scope)) element.setAttribute(name, ''); continue; }
      const value = fill(text, scope);
      // The frame can't load files anyway. This stops a value from asking.
      if (name === 'style' && /url\s*\(|image|src\s*\(|\\/i.test(value)) continue;
      element.setAttribute(name, value);
    }
    for (const { names, rule } of node.classes) if (isTrue(rule, scope)) element.classList.add(...names);
    for (const child of node.children) add(child, scope, element);
    into.append(element);
  };
  const page = document.createDocumentFragment();
  for (const node of nodes) add(node, shown, page);
  return page;
}

const isBusy = (element: Element) => element === (element.getRootNode() as ShadowRoot).activeElement;

/** Changes only what's different, so typing, focus and transitions survive. */
export function morph(from: ParentNode & Node, to: ParentNode & Node): void {
  const next = [...to.childNodes];
  next.forEach((want, i) => {
    const have = from.childNodes[i];
    if (!have) { from.appendChild(want); return; }
    if (have.nodeName !== want.nodeName) { have.replaceWith(want); return; }
    if (!(have instanceof Element) || !(want instanceof Element)) { if (have.nodeValue !== want.nodeValue) have.nodeValue = want.nodeValue; return; }
    for (const { name } of [...have.attributes]) if (!want.hasAttribute(name)) have.removeAttribute(name);
    for (const { name, value } of want.attributes) if (have.getAttribute(name) !== value) have.setAttribute(name, value);
    const wasText = have.textContent;
    morph(have, want);
    // What someone typed or ticked hides the attributes, so the app's own values have to be set directly.
    if (have instanceof HTMLInputElement && !isBusy(have) && want.hasAttribute('value') && !['radio', 'checkbox'].includes(have.type)) have.value = want.getAttribute('value')!;
    if (have instanceof HTMLInputElement && want.hasAttribute('checked')) have.checked = true;
    if (have instanceof HTMLTextAreaElement && !isBusy(have) && have.textContent !== wasText) have.value = have.textContent;
    if (have instanceof HTMLOptionElement && want.hasAttribute('selected')) have.selected = true;
  });
  while (from.childNodes.length > next.length) from.lastChild!.remove();
}
