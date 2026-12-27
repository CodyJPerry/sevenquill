import assert from 'node:assert';
import { spawn, type ChildProcess } from 'node:child_process';
import { render, type Op, type Who } from '../prototype/src/model';
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
let srv: ChildProcess;
async function up() {
  srv = spawn('npx', ['wrangler', 'dev', '--port', '8790', '--persist-to', '.wrangler/t'], { stdio: 'ignore', detached: true });
  for (let i = 0; i < 60; i++) { try { await fetch('http://localhost:8790/ping'); return; } catch { await wait(300); } }
  throw Error('server did not start');
}
const down = async () => { process.kill(-srv.pid!, 'SIGKILL'); await wait(1200); };
const room = '/r' + Date.now();
class Client {
  ops = new Map<number, any>(); out = new Map<string, any>(); ws?: WebSocket; n = 0;
  constructor(public who: Who) {}
  get since() { return Math.max(0, ...this.ops.keys()); }
  open() { return new Promise<void>((ok, no) => {
    const ws = this.ws = new WebSocket(`ws://localhost:8790${room}?who=${this.who}&since=${this.since}`);
    ws.onmessage = e => { const o = JSON.parse(e.data as string); this.ops.set(o.id, o); this.out.delete(o.ref); };
    ws.onopen = () => { for (const [key, op] of this.out) ws.send(JSON.stringify({ key, op })); ok(); }; ws.onerror = () => no(Error('ws'));
  }); }
  edit(op: any) { const key = `${this.who}-${++this.n}`; this.out.set(key, op); if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ key, op })); }
  drop() { this.ws?.close(); this.ws = undefined; }
  list() { return [...this.ops.values()].sort((a, b) => a.id - b.id) as Op[]; }
}
const F = [['hero', 'title'], ['hero', 'body'], ['stalls', 'a'], ['details', 'when']];
const rnd = (n: number) => Math.floor(Math.random() * n);
try {
  await up();
  const cs = (['you', 'sam', 'claude'] as Who[]).map(w => new Client(w));
  await Promise.all(cs.map(c => c.open()));
  let edits = 0, drops = 0;
  for (let i = 0; i < 300; i++) {
    const c = cs[rnd(3)], k = rnd(10);
    if (k === 0) { if (c.ws) { c.drop(); drops++; } else await c.open(); continue; }
    const [block, key] = F[rnd(4)];
    c.edit(k === 1 ? { kind: 'insert', block: `n${c.who}${i}`, after: 'hero', data: { id: `n${c.who}${i}`, type: 'note', props: { title: 't' } }, label: 'l' }
      : k === 2 ? { kind: 'move', block: 'quote', after: ['hero', 'stalls', 'details'][rnd(3)], label: 'l' }
      : { kind: 'set', block, key, value: `${c.who} ${i}`, label: 'l' });
    edits++; if (i % 10 === 0) await wait(15);
  }
  for (const c of cs) if (!c.ws) await c.open();
  await wait(1000);
  const same = () => { for (const hide of [null, 'you', 'sam', 'claude']) { const v = cs.map(c => JSON.stringify(render(c.list(), o => o.who !== hide))); assert(v.every(x => x === v[0])); } };
  assert(cs.every(c => c.ops.size === edits), cs.map(c => c.ops.size) + ' vs ' + edits); same();
  assert(/^(you|sam|claude) \d+$/.test(render(cs[0].list(), () => true).blocks.hero.props.title));
  console.log(`agree: ${edits} edits, ${drops} dropped connections, all 3 clients match with each layer on or off`);
  await down(); cs.forEach(c => c.drop());
  cs[1].edit({ kind: 'set', block: 'hero', key: 'title', value: 'Written while the server was down', label: 'l' });
  await up(); const late = new Client('you'); for (const c of [...cs, late]) await c.open(); await wait(800); cs.push(late);
  assert(cs.every(c => c.ops.size === edits + 1)); same();
  assert.equal(render(late.list(), () => true).blocks.hero.props.title, 'Written while the server was down');
  console.log('restart: nothing lost after a forced server kill, offline edit arrived, new joiner matches');
  const t: number[] = []; for (let i = 0; i < 50; i++) { const s = performance.now(), n = cs[0].ops.size; cs[1].edit({ kind: 'set', block: 'hero', key: 'title', value: 'x' + i, label: 'l' }); while (cs[0].ops.size === n) await new Promise(r => setImmediate(r)); t.push(performance.now() - s); }
  console.log('local delay ms, median', t.sort((a, b) => a - b)[25].toFixed(1));
  // Known weak spots in the prototype's rules
  const note = { id: 1, who: 'sam', kind: 'insert', block: 's', after: 'hero', data: { id: 's', type: 'note', props: {} }, label: '' } as Op;
  const mine = { id: 2, who: 'you', kind: 'insert', block: 'y', after: 's', data: { id: 'y', type: 'note', props: {} }, label: '' } as Op;
  const mv = { id: 3, who: 'you', kind: 'move', block: 'quote', after: 's', label: '' } as Op;
  const v = render([note, mine, mv], o => o.who !== 'sam');
  console.log('neighbour hidden: order', v.order.join(' '), '| move reported as waiting:', v.waiting.has(3));
} finally { try { await down(); } catch {} }
process.exit(0);
