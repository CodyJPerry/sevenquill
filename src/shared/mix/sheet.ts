import { buildMix } from './build-mix';
import { type BlockKind, FIRST_KIND, type Look, type UnsentMixChange } from './changes';

export type SheetBlock = { ref: string; kind: BlockKind; layout: string; words: Readonly<Record<string, string>> };
export type DesignerSheet = { look: Look | null; blocks: SheetBlock[] };

const LAST_KIND: BlockKind = 'contact';
const rank = ({ kind }: SheetBlock) => (kind === FIRST_KIND ? 0 : kind === LAST_KIND ? 2 : 1);

/** Every designer's newest page, top to bottom, by designer. The header stays first and the contact block last, whatever order they arrive in. */
export function designerSheets(changes: readonly UnsentMixChange[]): Record<string, DesignerSheet> {
  const byRef = new Map(changes.map(change => [change.ref, change]));
  return Object.fromEntries(Object.entries(buildMix(changes).sheets).map(([designer, sheet]) => {
    const look = sheet.look ? byRef.get(sheet.look) : null;
    const blocks = Object.values(sheet.blocks).flatMap((ref): SheetBlock[] => {
      const change = byRef.get(ref)!;
      return change.type === 'block' ? [{ ref, kind: change.kind, layout: change.layout, words: change.words }] : [];
    });
    return [designer, { look: look?.type === 'look' ? look.look : null, blocks: blocks.sort((a, b) => rank(a) - rank(b)) }];
  }));
}
