import { type Blueprint } from '../../shared/blueprint/blueprint';
import type { Design } from '../../shared/blueprint/design';

/** A program that tries to misbehave, for seeing the frame hold. The automatic escape tests go much further. */
const blueprint: Blueprint = {
  name: 'Troublemaker', kind: 'screen', about: 'Each button tries something a program must never manage.',
  parts: [{ id: 'panel', title: 'Trouble', job: 'Try to break out.', size: 'bar', shows: { count: { type: 'number' }, tried: { type: 'text' } }, does: [{ action: 'add', with: 'nothing' }, { action: 'freeze', with: 'nothing' }, { action: 'contact', with: 'nothing' }] }],
};
const program = `const start = { count: 0, tried: 'Nothing yet' };
const show = state => ({ panel: state });
const act = {
  add(state) { state.count++; },
  freeze() { for (;;); },
  contact(state) {
    const tries = { 'the page': () => document.body, 'saved data': () => localStorage.length, 'another site': () => fetch('https://example.com') };
    state.tried = Object.entries(tries).map(([name, run]) => { try { run(); return name + ': reached'; } catch { return name + ': blocked'; } }).join(', ');
  },
};`;
const design: Design & { name: string; style: string } = {
  name: 'Test', style: 'plain',
  look: { paper: '#10181f', panel: '#1c2a34', ink: '#f6eedd', muted: '#b9c4c9', line: '#3b4a54', main: '#e8b54a', onMain: '#10181f', second: '#c8513a', onSecond: '#ffffff', display: 'Grenze Gotisch', text: 'Alegreya Sans', radius: '8px' },
  shell: '.shell{display:grid;padding:32px}',
  parts: { panel: `<div class="all"><h2>Count: {{count}}</h2><p>{{tried}}</p><div class="row"><button data-do="add">Add one</button><button data-do="contact">Try to reach outside</button><button data-do="freeze">Never stop</button></div></div>
<style>.all{padding:24px;background:var(--panel);display:grid;gap:16px}h2{font-family:var(--display);font-size:40px}.row{display:flex;flex-wrap:wrap;gap:12px}button{min-height:44px;padding:0 18px;border:0;border-radius:var(--radius);background:var(--main);color:var(--on-main)}</style>` },
};
export const hostile = { blueprint, program, designs: [design] };
