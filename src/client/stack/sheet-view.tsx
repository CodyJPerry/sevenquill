import { memo, type CSSProperties } from 'react';
import { fieldKey, type Page } from '../../shared/build-page';
import type { UnsentChange } from '../../shared/changes';
import { textOf } from '../../shared/outcome';
import { HEADER_ID, ORIGINAL } from '../../shared/page';
import type { Layout } from '../layout';
import { sectionName } from '../names';
import { SectionBody } from '../section-body';
import type { SheetContent } from './sheets';

type Props = {
  /** Null for the original page. */
  content: SheetContent | null;
  page: Page;
  /** Every section any sheet touches, including removed ones, so a sheet's pieces keep their place whatever is switched. */
  slots: Page;
  /** The change showing on each line. */
  showing: ReadonlyMap<string, string>;
  /** Flat, only what really shows is drawn, so all the sheets together look like the finished page. */
  isFlat: boolean;
  layout: Layout;
  reasonFor: (change: UnsentChange) => string | null;
  colorOf: (author: string) => string;
};

const originalText = new Map(ORIGINAL.flatMap(({ id, fields }) => Object.entries(fields).map(([field, text]) => [fieldKey(id, field), text])));

/** One person's work, or the original page, on its own sheet. */
export const SheetView = memo(function SheetView({ content, page, slots, showing, isFlat, layout, reasonFor, colorOf }: Props) {
  const heightOf = (id: string) => layout.heights[slots.sections[id]!.kind];
  const topsOf = (order: readonly string[]) => {
    let next = 0;
    return new Map(order.map(id => [id, (next += heightOf(id)) - heightOf(id)]));
  };
  const slotTops = topsOf(slots.order);
  const pageTops = topsOf(page.order.filter(id => slots.sections[id]));

  return slots.order.map(id => {
    const { kind } = slots.sections[id]!;
    const isOnPage = pageTops.has(id);
    const inOriginal = originalText.has(fieldKey(id, 'title')) || originalText.has(fieldKey(id, 'text'));
    const scene = id === HEADER_ID ? content?.lines.get(fieldKey(id, 'scene')) : undefined;
    const sceneShows = scene !== undefined && (!isFlat || showing.get(fieldKey(id, 'scene')) === scene.ref);
    const hasPaper = content ? content.added.has(id) || sceneShows : inOriginal;
    const sceneNow = isFlat ? page.sections[id]?.fields.scene : scene && textOf(scene, 'scene');
    const move = isFlat ? undefined : content?.moves.get(id);
    const removal = isFlat ? undefined : content?.removals.get(id);

    const line = (field: string) => {
      const key = fieldKey(id, field);
      const own = content?.lines.get(key);
      const shows = isOnPage && (content ? own !== undefined && showing.get(key) === own.ref : !showing.has(key));
      const isHere = content ? own !== undefined : inOriginal;
      const isDrawn = isHere && (shows || !isFlat);
      // A line that isn't drawn still takes the finished page's words, so everything below it lines up on every sheet.
      const text = isDrawn ? (own ? textOf(own, field) : originalText.get(key)) : (page.sections[id]?.fields[field] ?? slots.sections[id]!.fields[field]);
      const reason = own && !shows ? reasonFor(own) : null;
      const state = !isDrawn ? 'unseen' : isFlat || !own ? (shows || isFlat ? '' : 'under') : shows ? 'piece' : 'piece under';
      return (
        <span className={`line ${state} ${own && !page.statuses.has(own.ref) ? 'switched-off' : ''}`} style={own && ({ '--author': colorOf(own.author) } as CSSProperties)}>
          {text}
          {reason && !isFlat && <em>{reason}</em>}
        </span>
      );
    };

    const mark = (change: UnsentChange, what: string, className: string) => (
      <div className={`mark ${className} ${page.statuses.get(change.ref)?.kind === 'showing' ? '' : 'faint'}`} style={{ '--author': colorOf(change.author) } as CSSProperties}>
        <span>{what}: {sectionName(slots, id)}{reasonFor(change) && <em>{reasonFor(change)}</em>}</span>
      </div>
    );
    return (
      <section
        key={id}
        data-name={sectionName(slots, id)}
        className={`section ${kind} ${sceneNow === 'night' ? 'night' : ''} ${hasPaper ? '' : 'bare'} ${isFlat && !isOnPage ? 'gone' : ''}`}
        style={{ height: heightOf(id), transform: `translateY(${(isFlat ? pageTops.get(id) : undefined) ?? slotTops.get(id)!}px)` }}
      >
        <SectionBody kind={kind} hasScene={hasPaper} line={line} />
        {move && mark(move, 'Moved here', 'moved')}
        {removal && mark(removal, 'Removed', 'removed')}
      </section>
    );
  });
});
