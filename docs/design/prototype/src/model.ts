// Sample data and layer rules for the Layers prototype. No network, no real accounts.
export type Who = 'you' | 'sam' | 'claude' | 'noor' | 'ines' | 'theo' | 'ada' | 'bram' | 'cleo' | 'dev' | 'edie' | 'finn';
/** 'more' is several people's work bundled on one sheet, used past six people. */
export type Sheet = Who | 'base' | 'more';
export type Kind = 'hero' | 'note' | 'memo' | 'stalls' | 'quote' | 'details';
export type Op = { id: number; who: Who; label: string } & (
  | { kind: 'set'; block: Kind; key: string; value: string }
  | { kind: 'insert'; block: Kind; after: Kind; trail?: Kind[]; props: Record<string, string> }
  | { kind: 'remove'; block: Kind }
  | { kind: 'move'; block: Kind; after: Kind; trail?: Kind[] });

export const PEOPLE: Record<Who, { name: string; role: string; pigment: string }> = {
  you: { name: 'You', role: 'Editing now', pigment: 'Lapis' },
  sam: { name: 'Sam', role: 'Recorded', pigment: 'Verdigris' },
  claude: { name: 'Claude', role: 'AI agent, recorded', pigment: 'Vermilion' },
  noor: { name: 'Noor', role: 'Recorded', pigment: 'Orpiment' },
  ines: { name: 'Ines', role: 'Recorded', pigment: 'Madder' },
  theo: { name: 'Theo', role: 'Recorded', pigment: 'Orchil' },
  ada: { name: 'Ada', role: 'Recorded', pigment: 'Azurite' },
  bram: { name: 'Bram', role: 'Recorded', pigment: 'Malachite' },
  cleo: { name: 'Cleo', role: 'Recorded', pigment: 'Umber' },
  dev: { name: 'Dev', role: 'Recorded', pigment: 'Lead white' },
  edie: { name: 'Edie', role: 'Recorded', pigment: 'Realgar' },
  finn: { name: 'Finn', role: 'Recorded', pigment: 'Ash' },
};
export type Crowd = 3 | 6 | 12;
export const GROUPS: Record<Crowd, Who[]> = {
  3: ['sam', 'claude', 'you'], 6: ['sam', 'claude', 'noor', 'ines', 'theo', 'you'],
  12: ['ada', 'bram', 'cleo', 'dev', 'edie', 'finn', 'sam', 'claude', 'noor', 'ines', 'theo', 'you'],
};
/** The page is laid out twice, so writing on a phone happens at a readable size. */
export type Geo = { W: number; H: Record<Kind, number>; narrow: boolean };
export const WIDE: Geo = { W: 860, narrow: false, H: { hero: 400, note: 160, memo: 160, stalls: 290, quote: 190, details: 200 } };
export const NARROW: Geo = { W: 560, narrow: true, H: { hero: 430, note: 190, memo: 190, stalls: 470, quote: 230, details: 260 } };
export const SECTION: Record<Kind, string> = { hero: 'Header', note: 'Lantern note', memo: 'Your note', stalls: 'Stalls', quote: 'Visitor quote', details: 'Getting there' };
const ORDER: Kind[] = ['hero', 'stalls', 'quote', 'details'];
export const BASE: Record<string, string> = {
  'hero.scene': 'day', 'hero.title': 'Winter Market', 'hero.body': 'A local craft market in the old town square.', 'hero.cta': 'Plan your visit',
  'stalls.title': 'Stalls', 'stalls.a': 'Ironwork', 'stalls.ad': 'Hooks, hinges and hand-forged knives.', 'stalls.b': 'Candles', 'stalls.bd': 'Candles for sale.', 'stalls.c': 'Hot food', 'stalls.cd': 'Smoked pork, chestnuts and cider.',
  'quote.text': 'I came for a candle and stayed until they put the fires out.', 'quote.by': 'A visitor last year',
  'details.title': 'Getting there', 'details.when': 'Saturday, 4 to 10 pm', 'details.where': 'Old Town Square', 'details.price': 'Free entry',
};
const ALL: Op[] = ([
  { who: 'ada', kind: 'set', block: 'stalls', key: 'b', value: 'Candlemakers', label: 'Renamed the candle stall' },
  { who: 'bram', kind: 'set', block: 'hero', key: 'title', value: 'The Winter Fair', label: 'Tried a shorter title' },
  { who: 'cleo', kind: 'set', block: 'stalls', key: 'c', value: 'Fire kitchen', label: 'Renamed the food stall' },
  { who: 'cleo', kind: 'set', block: 'stalls', key: 'cd', value: 'Chestnuts, smoked pork and mulled cider.', label: 'Reworded the food stall' },
  { who: 'dev', kind: 'set', block: 'quote', key: 'by', value: 'Marta, who came back twice', label: 'Named the visitor' },
  { who: 'edie', kind: 'set', block: 'details', key: 'title', value: 'Find us', label: 'Shortened a heading' },
  { who: 'finn', kind: 'set', block: 'details', key: 'price', value: 'Free, no ticket needed', label: 'Made the price clearer' },
  { who: 'sam', kind: 'set', block: 'hero', key: 'title', value: 'The Ember Fair', label: 'Renamed the event' },
  { who: 'sam', kind: 'set', block: 'hero', key: 'scene', value: 'night', label: 'Changed the scene to night' },
  { who: 'claude', kind: 'set', block: 'hero', key: 'body', value: 'Forty makers, one square, and a fire at every stall.', label: 'Rewrote the intro' },
  { who: 'noor', kind: 'set', block: 'stalls', key: 'a', value: 'Forge and anvil', label: 'Renamed the ironwork stall' },
  { who: 'sam', kind: 'insert', block: 'note', after: 'hero', props: { title: 'Bring a lantern', body: 'We switch off the street lights at six.' }, label: 'Added a lantern note' },
  { who: 'you', kind: 'set', block: 'stalls', key: 'cd', value: 'Chestnuts, smoked pork and mulled cider.', label: 'Reworded the hot food stall' },
  { who: 'claude', kind: 'set', block: 'note', key: 'title', value: 'Bring a lantern, leave with a light', label: 'Reworded Sam’s note' },
  { who: 'ines', kind: 'set', block: 'stalls', key: 'title', value: 'Forty stalls, all handmade', label: 'Rewrote the stalls heading' },
  { who: 'sam', kind: 'set', block: 'details', key: 'when', value: 'Saturday, dusk to midnight', label: 'Changed the hours' },
  { who: 'claude', kind: 'set', block: 'hero', key: 'title', value: 'One night, forty fires', label: 'Changed the title again' },
  { who: 'noor', kind: 'set', block: 'stalls', key: 'ad', value: 'Watch a hook made in four minutes.', label: 'Rewrote the ironwork line' },
  { who: 'theo', kind: 'move', block: 'details', after: 'stalls', label: 'Moved Getting there up' },
  { who: 'claude', kind: 'set', block: 'stalls', key: 'bd', value: 'Beeswax, poured while you wait.', label: 'Rewrote the candle stall' },
  { who: 'ines', kind: 'set', block: 'details', key: 'where', value: 'Old Town Square, by the clock', label: 'Made the place clearer' },
  { who: 'claude', kind: 'remove', block: 'quote', label: 'Removed the visitor quote' },
  { who: 'noor', kind: 'set', block: 'hero', key: 'cta', value: 'See the stalls', label: 'Changed the button' },
  { who: 'theo', kind: 'set', block: 'details', key: 'when', value: 'Saturday, dusk to last fire', label: 'Changed the hours again' },
  { who: 'you', kind: 'set', block: 'details', key: 'price', value: 'Free, bring coins for cider', label: 'Added a note about coins' },
] as Omit<Op, 'id'>[]).map((o, i) => ({ ...o, id: i + 1 }) as Op);
/** Recorded work only. Your own sheet starts blank. The first part is already on the page; the rest arrives while you watch. */
export const recorded = (n: Crowd) => ALL.filter(o => o.who !== 'you' && GROUPS[n].includes(o.who));
/** Longest text a field takes, so a line can't outgrow its section. */
export const LIMIT = (f: string) => ({ 'hero.title': 40, 'quote.text': 90 } as Record<string, number>)[f] ?? (/\.(a|b|c)$/.test(f) ? 18 : /title/.test(f) ? 40 : /cta/.test(f) ? 26 : /details/.test(f) ? 34 : 64);

export type State = 'showing' | 'covered' | 'waiting' | 'off';
export type View = {
  /** Sections on the finished page, in order. */ order: Kind[];
  /** Every section any sheet touches, in a stable order, so sheets never jump when you switch one. */ slots: Kind[];
  /** Whose value shows for each field. */ owner: Record<string, Op>;
  status: Map<number, { state: State; why?: string }>;
};
const whose = (w: Who) => w === 'you' ? 'your' : `${PEOPLE[w].name}’s`;

function arrange(ops: Op[], keepRemoved: boolean): Kind[] {
  const order = [...ORDER];
  // A section remembers the ones above it, and settles under the nearest that still shows.
  const put = (o: { block: Kind; after: Kind; trail?: Kind[] }) => { const near = (o.trail ?? [o.after, 'hero']).find(k => order.includes(k)); order.splice(near ? order.indexOf(near) + 1 : 0, 0, o.block); };
  for (const o of ops) {
    const i = order.indexOf(o.block);
    if (o.kind === 'insert' && i < 0) put(o);
    if (o.kind === 'move' && i >= 0) { order.splice(i, 1); put(o); }
    if (o.kind === 'remove' && !keepRemoved && i >= 0) order.splice(i, 1);
  }
  return order;
}

export function resolve(ops: Op[], shows: (o: Op) => boolean): View {
  const status: View['status'] = new Map(), owner: View['owner'] = {}, live: Op[] = [], placed: Partial<Record<Kind, Op>> = {};
  for (const o of ops) {
    if (!shows(o)) { status.set(o.id, { state: 'off' }); continue; }
    const added = ops.find(q => q.kind === 'insert' && q.block === o.block);
    if (added && added !== o && !shows(added)) { status.set(o.id, { state: 'waiting', why: `Waiting for ${whose(added.who)} “${added.label}”` }); continue; }
    status.set(o.id, { state: 'showing' }); live.push(o);
    const keys = o.kind === 'set' ? [`${o.block}.${o.key}`] : o.kind === 'insert' ? Object.keys(o.props).map(k => `${o.block}.${k}`) : [];
    for (const f of keys) {
      const was = owner[f];
      if (was && was.kind === 'set') status.set(was.id, { state: 'covered', why: `Covered by ${whose(o.who)} “${o.label}”` });
      owner[f] = o;
    }
    if (o.kind === 'move') { const was = placed[o.block]; if (was) status.set(was.id, { state: 'covered', why: `Covered by ${whose(o.who)} “${o.label}”` }); placed[o.block] = o; }
  }
  const order = arrange(live, false);
  for (const o of live) if (o.kind !== 'remove' && !order.includes(o.block)) {
    const cut = live.findLast(q => q.kind === 'remove' && q.block === o.block)!;
    status.set(o.id, { state: 'covered', why: `Hidden by ${whose(cut.who)} “${cut.label}”` });
  }
  return { order, slots: arrange(ops, true), owner, status };
}
export const valueOf = (f: string, op?: Op) => !op ? BASE[f] ?? '' : op.kind === 'set' ? op.value : op.kind === 'insert' ? op.props[f.split('.')[1]] : BASE[f];
