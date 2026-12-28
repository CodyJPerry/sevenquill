import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { type Blueprint, programProblem, readBlueprint, readShown } from '../../src/shared/blueprint/blueprint';
import { type Design, designProblems, readLook, readPart, readShell } from '../../src/shared/blueprint/design';
import { readFromFrame } from '../../src/shared/blueprint/frame-messages';
import { type Node, readMarkup } from '../../src/shared/blueprint/markup';

const blueprint: Blueprint = {
  name: 'Lists', kind: 'screen', about: 'Keeps lists.',
  parts: [
    { id: 'top', title: 'Top', job: 'See the day.', size: 'bar', shows: { day: { type: 'text' } }, does: [] },
    { id: 'todo', title: 'To do', job: 'Tick things off.', size: 'wide', shows: { isEmpty: { type: 'flag' }, items: { type: 'list', item: { id: { type: 'text' }, name: { type: 'text' }, isDone: { type: 'flag' }, tags: { type: 'list', item: { label: { type: 'text' } } } } } }, does: [{ action: 'tick', with: 'the item’s id' }] },
  ],
};
const TODO = '<ul><li data-each="item in items" data-class="done: item.isDone"><button data-do="tick" data-with="{{item.id}}">{{item.name}}</button></li></ul><p data-if="isEmpty">Nothing left</p>';
const reasonsFor = (html: string) => { const read = readPart(blueprint, 'todo', html); return read.ok ? [] : read.reasons; };
const copy = (): Record<string, unknown> & { parts: Record<string, unknown>[] } => structuredClone(blueprint) as never;

describe('real builds', () => {
  const files = readdirSync('samples').filter(name => name.endsWith('.json'));
  test.each(files)('every design in %s follows its blueprint', file => {
    const build = JSON.parse(readFileSync(`samples/${file}`, 'utf8')) as { blueprint: unknown; program: string; designs: Design[] };
    const read = readBlueprint(build.blueprint);
    if (!read.ok) throw new Error(read.reasons.join());
    expect(programProblem(build.program)).toBeNull();
    expect(build.designs.length).toBeGreaterThanOrEqual(3);
    for (const design of build.designs) expect(designProblems(read.value, design)).toEqual([]);
  });
});

describe('a blueprint', () => {
  test('is read back the same, without anything extra', () => {
    expect(readBlueprint({ ...copy(), surprise: 1 })).toEqual({ ok: true, value: blueprint });
  });
  test.each<[string, (raw: ReturnType<typeof copy>) => void]>([
    ['Two parts are called top', raw => { raw.parts[1]!.id = 'top'; }],
    ['A screen needs exactly one bar', raw => { raw.parts[0]!.size = 'wide'; }],
    ['There must be 1 to 8 parts', raw => { raw.parts = []; }],
    ['The kind must be screen or site', raw => { raw.kind = 'game'; }],
    ['todo lists an action twice', raw => { raw.parts[1]!.does = [{ action: 'tick' }, { action: 'tick' }]; }],
    ['todo has an action without a usable name', raw => { raw.parts[1]!.does = [{ action: 'constructor' }]; }],
    ['top.__proto__ isn’t a usable field name', raw => { raw.parts[0]!.shows = JSON.parse('{"__proto__":{"type":"text"}}'); }],
    ['top.day has an unknown type', raw => { raw.parts[0]!.shows = { day: { type: 'html' } }; }],
  ])('is refused when: %s', (reason, change) => {
    const raw = copy(); change(raw);
    const read = readBlueprint(raw);
    expect(read.ok ? [] : read.reasons).toContain(reason);
  });
  test.each([null, 'text', 7, [], {}])('is refused when it’s %j', raw => expect(readBlueprint(raw).ok).toBe(false));
});

describe('a part', () => {
  test('is accepted when it follows the blueprint', () => expect(reasonsFor(TODO)).toEqual([]));
  test.each([
    ['a script', `${TODO}<script>alert(1)</script>`, 'the element script'],
    ['a frame', `${TODO}<iframe></iframe>`, 'the element iframe'],
    ['a link', `${TODO}<a href="https://example.com">x</a>`, 'the element a'],
    ['a picture', `${TODO}<img src="x">`, 'the element img'],
    ['HTML inside a drawing', `${TODO}<svg><foreignObject></foreignObject></svg>`, 'the element foreignObject'],
    ['a handler', `${TODO}<b onclick="x()">x</b>`, 'the attribute onclick'],
    ['a handler in capitals', `${TODO}<b OnClick="x()">x</b>`, 'the attribute OnClick'],
    ['a form that goes elsewhere', `${TODO}<form action="//example.com"></form>`, 'the attribute action'],
    ['a password box', `${TODO}<input type="password">`, 'the type password'],
    ['a file box', `${TODO}<input type="file">`, 'the type file'],
    ['an unknown action', `${TODO}<button data-do="wipe">x</button>`, 'an unknown action, wipe'],
    ['a missing action', '<p>{{isEmpty}}</p>', 'no way to tick'],
    ['an unknown blank', `${TODO}<p>{{secret}}</p>`, 'an unknown blank, secret'],
    ['a blank used outside its repeat', `${TODO}<p>{{item.name}}</p>`, 'an unknown blank, item.name'],
    ['a blank that looks inside a list', `${TODO}<p>{{items.name}}</p>`, 'an unknown blank, items.name'],
    ['a built-in name', `${TODO}<p>{{constructor}}</p>`, 'an unknown blank, constructor'],
    ['a list printed as text', `${TODO}<p>{{items}}</p>`, 'a list printed as text, items'],
    ['a repeat over text', `${TODO}<p data-each="x in isEmpty">x</p>`, 'a repeat over something that isn’t a list, isEmpty'],
    ['code in a condition', `${TODO}<p data-if="alert(1)">x</p>`, 'the condition alert(1)'],
    ['an unknown place to go', `${TODO}<button data-go="nowhere">x</button>`, 'a link to an unknown part, nowhere'],
    ['an outside file in styles', `${TODO}<style>p{background:url(https://example.com/x)}</style>`, 'styles that load a file'],
    ['an imported style', `${TODO}<style>@import "https://example.com/x";</style>`, 'the style rule @import'],
    ['a disguised address', `${TODO}<style>p{background:u\\72l(//example.com)}</style>`, 'styles with an escape, an open string or an open comment'],
    ['an address hidden by a comment', `${TODO}<style>/* " */p{background:url(//example.com)}/* " */</style>`, 'styles that load a file'],
    ['an address in a style attribute', `${TODO}<p style="background:url(//example.com)">x</p>`, 'styles that load a file'],
    ['a fixed color', `${TODO}<style>p{color:#ff0000}</style>`, 'a fixed color'],
    ['a font by name', `${TODO}<style>p{font-family:"Comic Sans"}</style>`, 'a font name'],
    ['an element left open', `${TODO}<div>`, 'div that isn’t closed'],
    ['elements closed in the wrong order', `${TODO}<b><i>x</b></i>`, '</b> in the wrong place'],
  ])('is refused with %s', (_, html, reason) => expect(reasonsFor(html)).toContain(`todo has ${reason}`));

  test('may repeat inside a repeat, draw, and mask with a fixed color', () => {
    expect(reasonsFor(`${TODO}<p data-each="one in items"><i data-each="tag in one.tags">{{tag.label}}</i></p><svg viewBox="0 0 9 9"><path d="M0 0h9" fill="currentColor"/></svg><style>/* it's fine */p{mask:linear-gradient(#000,transparent);color:var(--ink)}p::before{content:"\\201C"}</style>`)).toEqual([]);
  });
});

test('hostile pieces dropped anywhere into real parts never survive reading', () => {
  const { designs } = JSON.parse(readFileSync('samples/pingbench.json', 'utf8')) as { designs: Design[] };
  const pieces = ['<script>x</script>', '<img src=x onerror=x>', '" onload="x', "' onfocus='x", '<iframe srcdoc="x">', '<a href="javascript:x">', '</style><script>', '<svg><script>x</script></svg>', '<!--', '-->', '<style>@import "x"</style>', '&#0;', '<math><mi>', '<template><script>x</script></template>', '<', '>', '`', '\u0000'];
  const visit = (node: Node): void => {
    if ('text' in node) return;
    expect(node.tag).not.toMatch(/^(script|img|iframe|a|math|template|object|embed|link|meta|base|use|image|animate|set|foreignObject)$/i);
    for (const [name] of node.attributes) expect(name).not.toMatch(/^on|href|src|action$|srcdoc/i);
    node.children.forEach(visit);
  };
  let seed = 11, survived = 0;
  const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 3000; i++) {
    const parts = Object.values(designs[pick(3)]!.parts), html = parts[pick(parts.length)]!, at = pick(html.length);
    let read; try { read = readMarkup(html.slice(0, at) + pieces[pick(pieces.length)] + html.slice(at)); } catch { continue; }
    survived++; read.nodes.forEach(visit);
  }
  expect(survived).toBeGreaterThan(50);
});

describe('an arrangement', () => {
  const problems = (css: string) => { const read = readShell(blueprint, css); return read.ok ? [] : read.reasons; };
  test('may place parts', () => expect(problems('.shell{display:grid;gap:8px}.shell > [data-part="top"], .shell>[data-part=todo]{grid-column:1}@media (max-width:700px){.shell > *{padding:4px}}')).toEqual([]));
  test.each([['body{display:none}', 'the selector body'], ['.shell [data-part=top] p{color:red}', 'the selector .shell [data-part=top] p'], ['.shell>[data-part=other]{order:1}', 'an unknown part, other'], ['.shell{background:url(//example.com)}', 'styles that load a file']])('is refused: %s', (css, reason) => expect(problems(css)).toContain(`The arrangement has ${reason}`));
});

test('a look needs real colors and a font we carry', () => {
  const look = (JSON.parse(readFileSync('samples/pingbench.json', 'utf8')) as { designs: Design[] }).designs[0]!.look;
  expect(readLook(look)).toEqual({ ok: true, value: look });
  for (const wrong of [{ paper: 'red;}body{' }, { display: 'Comic Sans' }, { radius: '8px;x' }]) expect(readLook({ ...look, ...wrong }).ok).toBe(false);
});

test('what a program hands back is made to fit the blueprint', () => {
  const problems: string[] = [];
  const shown = readShown(blueprint.parts[1]!.shows, { isEmpty: 'no', extra: 1, items: [{ id: 4, name: { toString: 1 }, isDone: true, tags: null }] }, 'todo', problem => problems.push(problem));
  expect(shown).toEqual({ isEmpty: false, items: [{ id: '4', name: '', isDone: true, tags: [] }] });
  expect(problems).toEqual(['todo.isEmpty isn’t a flag', 'todo.items.name isn’t a text', 'todo.items.tags isn’t a list']);
});

test('messages from a frame are read strictly', () => {
  expect(readFromFrame({ type: 'height', height: 1e9 })).toEqual({ type: 'height', height: 20_000 });
  expect(readFromFrame({ type: 'state', state: '{}', extra: 1 })).toEqual({ type: 'state', state: '{}' });
  for (const wrong of [null, 'ready', { type: 'height', height: NaN }, { type: 'go', top: -1 }, { type: 'state', state: {} }, { type: 'escape' }]) expect(readFromFrame(wrong)).toBeNull();
});
