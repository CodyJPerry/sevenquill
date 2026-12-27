import assert from 'node:assert';
import { render, BASE, Op } from './model';
const note = { id: 'n', type: 'note' as const, props: { title: 'A', body: 'B' } };
const ops: Op[] = [
  { id: 1, who: 'sam', kind: 'set', block: 'hero', key: 'title', value: 'S', label: '' },
  { id: 2, who: 'sam', kind: 'insert', block: 'n', after: 'hero', data: note, label: '' },
  { id: 3, who: 'claude', kind: 'set', block: 'hero', key: 'title', value: 'C', label: '' },
  { id: 4, who: 'claude', kind: 'set', block: 'n', key: 'title', value: 'A2', label: '' },
  { id: 5, who: 'claude', kind: 'move', block: 'details', after: 'n', label: '' },
  { id: 6, who: 'claude', kind: 'remove', block: 'quote', label: '' },
];
const all = render(ops, () => true);
assert.deepEqual(all.order, ['hero', 'n', 'details', 'stalls']);
assert.equal(all.blocks.hero.props.title, 'C'); assert.equal(all.covered.get(1), 'claude');
const noClaude = render(ops, o => o.who !== 'claude');
assert.equal(noClaude.blocks.hero.props.title, 'S'); assert.equal(noClaude.blocks.n.props.title, 'A');
assert.deepEqual(noClaude.order, ['hero', 'n', 'stalls', 'quote', 'details']);
const noSam = render(ops, o => o.who !== 'sam');
assert.equal(noSam.waiting.get(4)!.needs!.id, 2); assert.equal(noSam.blocks.n, undefined);
assert.deepEqual(noSam.order, ['hero', 'stalls', 'details']);
assert.deepEqual(render(ops, () => false).order, BASE.map(b => b.id));
assert.equal(BASE[0].props.title, 'Winter Market'); assert.equal(note.props.title, 'A');
console.log('model ok');
