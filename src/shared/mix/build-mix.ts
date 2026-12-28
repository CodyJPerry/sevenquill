import type { ChangeStatus } from '../build-page';
import { type BlockKind, FIRST_KIND, type Look, type LookPart, type UnsentMixChange } from './changes';

type Of<T extends UnsentMixChange['type']> = Extract<UnsentMixChange, { type: T }>;

/** One agent's whole page: the `ref` of the newest switched-on version of each thing it made. */
export type Sheet = { look: string | null; blocks: Partial<Record<BlockKind, string>> };

export type MixedBlock = {
  kind: BlockKind;
  layout: string;
  words: Record<string, string>;
  /** The agent who made it, and the exact version on the page. */
  agent: string;
  version: string;
  /** A later version waiting on the agent's sheet, or null. The page changes only when someone picks it. */
  newer: string | null;
  /** Who rewrote each line. Missing means the agent's own words. */
  editedBy: Record<string, string>;
};

export type Mix = {
  sheets: Record<string, Sheet>;
  /** The shared page, top to bottom. */
  blocks: MixedBlock[];
  /** Null when there is nothing to take a look from, such as when that agent's look is switched off. Draw it plainly. */
  look: Look | null;
  /** Which agent the colors and the type come from. Null along with `look`. */
  lookFrom: Record<LookPart, string | null>;
  /** One entry for every switched-on change, by `ref`. */
  statuses: Map<string, ChangeStatus>;
};

/**
 * Builds every agent's sheet and the shared page from the changes that are switched on, in order,
 * and says what became of each one. It only reads its inputs.
 */
export function buildMix(changes: readonly UnsentMixChange[], isOn: (change: UnsentMixChange) => boolean = () => true): Mix {
  const byRef = new Map(changes.map((change, position) => [change.ref, { change, position }]));
  const sheets: Mix['sheets'] = {};
  const statuses: Mix['statuses'] = new Map();
  const order: BlockKind[] = [];
  const picked = new Map<BlockKind, { pick: string; block: Of<'block'> }>();
  const removedBy = new Map<BlockKind, string>();
  /** Picks that did nothing, because they or the version they name are switched off. `reason` is the switch to flip. */
  const idlePicks: { block: Of<'block'>; reason: string }[] = [];
  const worn: Partial<Record<LookPart, Of<'look'>>> = {};
  let firstLook: Of<'look'> | null = null;
  const edits: Of<'set'>[] = [];

  /** Changes competing for one thing, oldest first. The last one wins. */
  const rivals = new Map<string, string[]>();
  const compete = (thing: string, ref: string) => rivals.set(thing, [...(rivals.get(thing) ?? []), ref]);
  const wait = (ref: string, reason: string | null) => statuses.set(ref, { kind: 'waiting', for: reason });
  const find = <T extends UnsentMixChange['type']>(ref: string, type: T): Of<T> | null => {
    const change = byRef.get(ref)?.change;
    return change?.type === type ? (change as Of<T>) : null;
  };
  const place = (kind: BlockKind, above: readonly BlockKind[]) => {
    const nearest = above.find(candidate => order.includes(candidate));
    const top = order[0] === FIRST_KIND ? 1 : 0;
    const spot = kind === FIRST_KIND ? 0 : nearest ? order.indexOf(nearest) + 1 : top;
    order.splice(spot, 0, kind);
  };
  const lift = (kind: BlockKind) => order.splice(order.indexOf(kind), 1);
  /** Why a kind isn't on the page: what removed it, or else the latest idle pick that would help. */
  const whyMissing = (kind: BlockKind, helps: (block: Of<'block'>) => boolean = () => true) =>
    removedBy.get(kind) ?? idlePicks.findLast(({ block }) => block.kind === kind && helps(block))?.reason ?? null;
  const sheetOf = (agent: string) => (sheets[agent] ??= { look: null, blocks: {} });

  for (const change of changes) {
    const { ref, author } = change;
    if (!isOn(change)) {
      if (change.type === 'pick') {
        const block = find(change.version, 'block');
        if (block) idlePicks.push({ block, reason: ref });
      }
      continue;
    }
    switch (change.type) {
      case 'block':
        sheetOf(author).blocks[change.kind] = ref;
        compete(`sheet ${author} ${change.kind}`, ref);
        break;
      case 'look':
        sheetOf(author).look = ref;
        compete(`sheet ${author} look`, ref);
        break;
      case 'pick': {
        const block = find(change.version, 'block');
        if (!block) { wait(ref, null); break; }
        if (!isOn(block)) {
          wait(ref, block.ref);
          idlePicks.push({ block, reason: block.ref });
          break;
        }
        if (!order.includes(block.kind)) place(block.kind, change.above);
        picked.set(block.kind, { pick: ref, block });
        compete(`block ${block.kind}`, ref);
        const look = sheets[block.author]?.look;
        firstLook ??= look ? find(look, 'look') : null;
        break;
      }
      case 'pick-look': {
        const source = find(change.version, 'look');
        if (!source || !isOn(source)) { wait(ref, source?.ref ?? null); break; }
        worn[change.part] = source;
        compete(`look ${change.part}`, ref);
        break;
      }
      case 'move':
        if (!order.includes(change.kind)) { wait(ref, whyMissing(change.kind)); break; }
        lift(change.kind);
        place(change.kind, change.above);
        compete(`place ${change.kind}`, ref);
        break;
      case 'remove':
        if (!order.includes(change.kind)) { wait(ref, whyMissing(change.kind)); break; }
        lift(change.kind);
        picked.delete(change.kind);
        removedBy.set(change.kind, ref);
        compete(`block ${change.kind}`, ref);
        // Its moves went with it. If it comes back, it's placed afresh.
        for (const moved of rivals.get(`place ${change.kind}`) ?? []) compete(`gone ${change.kind}`, moved);
        rivals.delete(`place ${change.kind}`);
        break;
      case 'set':
        edits.push(change);
    }
  }

  const words = new Map([...picked].map(([kind, { block }]) => [kind, { ...block.words }]));
  const editedBy = new Map([...picked.keys()].map(kind => [kind, {} as Record<string, string>]));
  // Edits are decided last, because they belong to a block and not to a moment: swap it back and they return.
  for (const edit of edits) {
    const written = find(edit.version, 'block');
    if (!written || !isOn(written)) { wait(edit.ref, written?.ref ?? null); continue; }
    const shown = picked.get(written.kind);
    if (!shown) { wait(edit.ref, whyMissing(written.kind, block => editFits(edit, written, block))); continue; }
    if (!editFits(edit, written, shown.block)) { wait(edit.ref, shown.pick); continue; }
    words.get(written.kind)![edit.field] = edit.value;
    editedBy.get(written.kind)![edit.field] = edit.author;
    compete(`line ${written.kind} ${edit.field}`, edit.ref);
  }

  // Decided last, so a covered change names the one you can see, not another covered one.
  for (const [thing, refs] of rivals) {
    const winner = thing.startsWith('gone ') ? rivals.get(thing.replace('gone', 'block'))!.at(-1)! : refs.at(-1)!;
    for (const ref of refs) statuses.set(ref, ref === winner ? { kind: 'showing' } : { kind: 'covered', by: winner });
  }

  const positionOf = (ref: string) => byRef.get(ref)!.position;
  const blocks = order.map((kind): MixedBlock => {
    const { block } = picked.get(kind)!;
    const latest = sheets[block.author]!.blocks[kind]!;
    return {
      kind, layout: block.layout, words: words.get(kind)!, agent: block.author, version: block.ref,
      newer: positionOf(latest) > positionOf(block.ref) ? latest : null,
      editedBy: editedBy.get(kind)!,
    };
  });
  return { sheets, blocks, ...combineLooks(worn, firstLook), statuses };
}

/**
 * An edit shows on the version it was made on, and on another version by the same agent if that line's own words are the same.
 * So a newer version keeps your phone number, but its new headline isn't hidden behind your edit of the old one.
 */
function editFits(edit: Of<'set'>, written: Of<'block'>, shown: Of<'block'>): boolean {
  if (written.ref === shown.ref) return true;
  return written.author === shown.author && edit.field in shown.words && written.words[edit.field] === shown.words[edit.field];
}

/** Until someone picks a look, the page wears the look its first block came with, so adding or swapping blocks never recolors it. */
function combineLooks(worn: Partial<Record<LookPart, Of<'look'>>>, firstLook: Of<'look'> | null): Pick<Mix, 'look' | 'lookFrom'> {
  const colors = worn.colors ?? firstLook ?? worn.type;
  const type = worn.type ?? firstLook ?? worn.colors;
  if (!colors || !type) return { look: null, lookFrom: { colors: null, type: null } };
  const { palette, art } = colors.look;
  return { look: { palette, art, type: type.look.type, shape: type.look.shape }, lookFrom: { colors: colors.author, type: type.author } };
}
