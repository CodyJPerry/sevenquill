export type Who = 'you' | 'sam' | 'claude';
export type Props = Record<string, string>;
export type Block = { id: string; type: 'hero' | 'note' | 'stalls' | 'details' | 'quote'; props: Props };
export type Draft =
  | { who: Who; kind: 'set'; block: string; key: string; value: string; label: string }
  | { who: Who; kind: 'insert'; block: string; after: string; data: Block; label: string }
  | { who: Who; kind: 'remove'; block: string; label: string }
  | { who: Who; kind: 'move'; block: string; after: string; label: string };
export type Op = Draft & { id: number };
export const NAMES: Record<Who, string> = { you: 'You', sam: 'Sam', claude: 'Claude' };

export const BASE: Block[] = [
  { id: 'hero', type: 'hero', props: { title: 'Winter Market', body: 'A local craft market in the old town square.', cta: 'Plan your visit', scene: 'day' } },
  { id: 'stalls', type: 'stalls', props: { title: 'Stalls', a: 'Ironwork', ad: 'Hooks, hinges and hand-forged knives.', b: 'Candles', bd: 'Candles for sale.', c: 'Hot food', cd: 'Smoked pork, chestnuts and cider.' } },
  { id: 'quote', type: 'quote', props: { text: 'I came for a candle and stayed until they put the fires out.', by: 'A visitor last year' } },
  { id: 'details', type: 'details', props: { title: 'Getting there', when: 'Saturday, 4 to 10 pm', where: 'Old Town Square', price: 'Free entry' } },
];

export type View = {
  order: string[];
  blocks: Record<string, Block>;
  /** Who last set a field ("hero.title"), or placed a whole block ("note1"). Missing means the original page. */
  owner: Record<string, Who>;
  /** Changes that can't apply because the section they touch isn't on the page. */
  waiting: Map<number, { block: string; needs: Op | null }>;
  /** Changes hidden by a later change to the same field. */
  covered: Map<number, Who>;
};

/** Replays every visible change over the original page. Nothing is ever deleted, so any subset can be shown. */
export function render(ops: Op[], shows: (op: Op) => boolean): View {
  const blocks: Record<string, Block> = {};
  for (const b of BASE) blocks[b.id] = { ...b, props: { ...b.props } };
  const order = BASE.map(b => b.id);
  const owner: View['owner'] = {}, waiting: View['waiting'] = new Map(), covered: View['covered'] = new Map();
  const last: Record<string, Op> = {};
  const place = (id: string, after: string) => {
    const at = order.indexOf(after);
    order.splice(after === '' ? 0 : at < 0 ? order.length : at + 1, 0, id);
  };
  for (const op of ops) {
    if (!shows(op)) continue;
    if (op.kind === 'insert') {
      blocks[op.block] = { ...op.data, props: { ...op.data.props } };
      place(op.block, op.after);
      owner[op.block] = op.who;
      for (const k of Object.keys(op.data.props)) owner[`${op.block}.${k}`] = op.who;
      continue;
    }
    const at = order.indexOf(op.block);
    if (at < 0) {
      const needs = ops.find(o => o.kind === 'insert' && o.block === op.block && !shows(o)) ?? null;
      waiting.set(op.id, { block: op.block, needs });
      continue;
    }
    if (op.kind === 'set') {
      const f = `${op.block}.${op.key}`;
      if (last[f]) covered.set(last[f].id, op.who);
      last[f] = op; owner[f] = op.who;
      blocks[op.block].props[op.key] = op.value;
    } else if (op.kind === 'remove') order.splice(at, 1);
    else if (op.after === '' || order.includes(op.after)) { order.splice(at, 1); place(op.block, op.after); owner[op.block] = op.who; }
  }
  return { order, blocks, owner, waiting, covered };
}
