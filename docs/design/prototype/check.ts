import assert from 'node:assert'; import { recorded, resolve, GROUPS, valueOf, type Op } from './src/model.ts';
for (const n of [3, 6, 12] as const) {
  const ops = recorded(n), slots = resolve(ops, () => true).slots.join();
  for (let m = 0; m < 2 ** ops.length; m += n === 3 ? 1 : n === 6 ? 37 : 9973) {
    const v = resolve(ops, o => !!(Math.floor(m / 2 ** ops.indexOf(o)) & 1));
    assert.equal(v.slots.join(), slots); assert.equal(new Set(v.order).size, v.order.length);
    for (const s of v.status.values()) assert(s.state === 'showing' || s.state === 'off' || s.why);
  }
  for (const w of GROUPS[n]) assert(w === 'you' || ops.some(o => o.who === w), w);
}
const ops = recorded(3), t = (off?: string) => valueOf('hero.title', resolve(ops, o => o.who !== off).owner['hero.title']);
assert.equal(t(), 'One night, forty fires'); assert.equal(t('claude'), 'The Ember Fair');
assert.match([...resolve(ops, o => o.who !== 'sam').status.values()].find(s => s.state === 'waiting')!.why!, /Waiting for Sam/);
// your note keeps its place when the section above it is switched off
const mine = { id: 99, who: 'you', kind: 'insert', block: 'memo', after: 'note', trail: ['note', 'hero'], props: { title: 'x' }, label: 'Added' } as Op;
assert.deepEqual(resolve([...ops, mine], o => o.who !== 'sam').order.slice(0, 2), ['hero', 'memo']);
// a change to a removed section says why it can't show
const late = { id: 100, who: 'you', kind: 'set', block: 'quote', key: 'by', value: 'x', label: 'Late' } as Op;
assert.match(resolve([...ops, late], () => true).status.get(100)!.why!, /Hidden by Claude/);
console.log('rules ok');
