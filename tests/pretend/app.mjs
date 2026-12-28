// One small app for tests: what a planner and a designer would send back.
export const BLUEPRINT = {
  name: 'Clay Days', kind: 'screen', about: 'Plans a day at the wheel.',
  parts: [
    { id: 'top', title: 'Today', job: 'See how the day is going.', size: 'bar', shows: { day: { type: 'text' }, left: { type: 'number' } }, does: [] },
    { id: 'todo', title: 'To do', job: 'Tick off each step.', size: 'wide', shows: { isEmpty: { type: 'flag' }, items: { type: 'list', item: { id: { type: 'text' }, name: { type: 'text' }, isDone: { type: 'flag' } } } }, does: [{ action: 'tick', with: 'the item’s id' }, { action: 'add', with: 'form fields: name' }] },
  ],
};
export const PROGRAM = `const start = { items: [{ id: 'a', name: 'Wedge the clay', isDone: false }, { id: 'b', name: 'Center it', isDone: false }], next: 1 };
function show(state) { return { top: { day: 'Saturday', left: state.items.filter(item => !item.isDone).length }, todo: { isEmpty: !state.items.length, items: state.items } }; }
const act = {
  tick(state, id) { const item = state.items.find(one => one.id === id); if (item) item.isDone = !item.isDone; },
  add(state, { name }) { if (name) state.items.push({ id: 'n' + state.next++, name, isDone: false }); },
};`;
export const LOOK = { paper: '#ffffff', panel: '#f2f2f2', ink: '#111111', muted: '#444444', line: '#999999', main: '#1f3a5f', onMain: '#ffffff', second: '#f0c15a', onSecond: '#111111', display: 'Space Mono', text: 'Figtree', radius: '4px' };
export const SHELL = '.shell{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;padding:16px}.shell > [data-part=top]{grid-row:1}.shell > [data-part=todo]{grid-row:2}';
const BOX = '.box{box-sizing:border-box;min-height:100%;padding:20px;background:var(--panel);color:var(--ink);font-family:var(--text)}';
export const TOP = `<div class="box"><b>{{day}}</b><p>{{left}} left</p></div><style>${BOX}</style>`;
export const todo = (hello, extra = '') => `<div class="box"><h2>${hello}</h2><p data-if="isEmpty">Nothing to do</p><ul><li data-each="item in items" data-class="done: item.isDone"><button data-do="tick" data-with="{{item.id}}">{{item.name}}</button></li></ul><form data-do="add"><input name="name" aria-label="New step"><button type="submit">Add</button></form></div><style>${BOX}ul{padding:0;list-style:none}button,input{min-height:44px;font:inherit;color:var(--ink);background:var(--paper);border:1px solid var(--ink)}.done{text-decoration:line-through}${extra}</style>`;
/** Its heading is taller than the space it's given, so the bottom of the words is cut off. */
export const CUT_OFF = 'h2{height:12px;overflow:hidden;font-size:30px;line-height:40px}';
