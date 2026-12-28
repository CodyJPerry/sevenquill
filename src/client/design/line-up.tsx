import type { BlockKind } from '../../shared/mix/changes';
import { USUAL_ORDER } from '../../shared/mix/picking';
import type { DesignerSheet } from '../../shared/mix/sheet';

const TOGETHER: Readonly<Record<BlockKind, string>> = {
  header: 'Headers', features: 'Features', story: 'Stories', photo: 'Photos', steps: 'Steps', schedule: 'Schedules',
  gallery: 'Galleries', people: 'People', prices: 'Prices', promise: 'Promises', questions: 'Questions', contact: 'Contact',
};

/** Chooses between everyone's posters and one kind of block from everyone. */
export function LineUp({ sheets, kind, onChoose }: { sheets: Record<string, DesignerSheet>; kind: BlockKind | null; onChoose: (kind: BlockKind | null) => void }) {
  const counts = USUAL_ORDER.map(one => [one, Object.values(sheets).filter(({ blocks }) => blocks.some(block => block.kind === one)).length] as const);
  return (
    <nav className="line-up" aria-label="Compare">
      <button aria-pressed={!kind} onClick={() => onChoose(null)}>Posters</button>
      {counts.map(([one, amount]) => amount > 0 && <button key={one} aria-pressed={kind === one} onClick={() => onChoose(one)}>{TOGETHER[one]} <small>{amount}</small></button>)}
    </nav>
  );
}
