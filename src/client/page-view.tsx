import { useLayoutEffect, useRef, useState, type FocusEvent, type MouseEvent } from 'react';
import { fieldKey, type Page } from '../shared/build-page';
import type { Author, UnsentChange } from '../shared/changes';
import { lineLength } from '../shared/limits';
import type { Section } from '../shared/page';
import { useLayout } from './layout';
import { Line } from './line';
import { lineCredit, lineName, sectionName } from './names';
import { Scene } from './scene';

/** The section whose tools are open, and the line last used in it. */
export type Picked = { section: string; field: string | null };

type Props = {
  page: Page;
  changes: readonly UnsentChange[];
  authors: readonly Author[];
  me: Author | null;
  picked: Picked | null;
  showWriters: boolean;
  onPick: (picked: Picked) => void;
  /** Missing when the page can only be read. */
  onEdit?: (section: string, field: string, value: string) => void;
  onCutOff: (section: string, field: string, value: string) => void;
  say: (message: string) => void;
};

/** The finished page, drawn at a fixed size and scaled to fit. */
export function PageView(props: Props) {
  const { page, showWriters } = props;
  const { layout, isNarrow } = useLayout();
  const desk = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(layout.width);
  const [isTyping, setIsTyping] = useState(false);
  const inDocument = useSteadyOrder(page.order, isTyping);

  useLayoutEffect(() => {
    const measure = () => setRoom(desk.current!.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(desk.current!);
    return () => observer.disconnect();
  }, []);

  const tops = new Map<string, number>();
  let height = 0;
  for (const id of page.order) {
    tops.set(id, height);
    height += layout.heights[page.sections[id]!.kind];
  }
  const scale = Math.min(room / layout.width, 1);
  const isLine = (target: EventTarget | null) => target instanceof HTMLElement && target.dataset.line !== undefined;

  return (
    <div ref={desk} className="desk" style={{ height: height * scale }}>
      <div
        className={`page ${isNarrow ? 'narrow' : ''} ${showWriters ? 'show-writers' : ''}`}
        style={{ width: layout.width, height, transform: `scale(${scale})` }}
        onFocus={event => setIsTyping(isLine(event.target))}
        onBlur={event => setIsTyping(isLine(event.relatedTarget))}
      >
        {inDocument.map(id => {
          const section = page.sections[id]!;
          return <SectionView key={id} {...props} section={section} top={tops.get(id)!} height={layout.heights[section.kind]} />;
        })}
      </div>
    </div>
  );
}

/**
 * Reading order follows the page, except while a line is being written: moving its element would drop the keyboard.
 * Sections are placed by `top`, so the page still looks right in the meantime.
 */
function useSteadyOrder(order: readonly string[], isTyping: boolean): readonly string[] {
  const held = useRef(order);
  const steady = isTyping ? [...held.current.filter(id => order.includes(id)), ...order.filter(id => !held.current.includes(id))] : order;
  useLayoutEffect(() => void (held.current = steady));
  return steady;
}

function SectionView({ section, top, height, page, changes, authors, me, picked, onPick, onEdit, onCutOff, say }: Props & { section: Section; top: number; height: number }) {
  const { id, kind, fields } = section;
  const line = (field: string) => (
    <Line
      id={fieldKey(id, field)}
      value={fields[field]!}
      limit={lineLength(kind, field)}
      name={lineName(page, id, field)}
      credit={lineCredit(page, id, field, { changes, authors, me })}
      writer={authors.find(author => author.id === page.writtenBy[fieldKey(id, field)])}
      onFinish={onEdit && (text => onEdit(id, field, text))}
      onCutOff={text => onCutOff(id, field, text)}
      say={say}
    />
  );
  const pick = (event: FocusEvent | MouseEvent) => {
    const key = (event.target as Element).closest<HTMLElement>('[data-line]')?.dataset.line;
    onPick({ section: id, field: key ? key.slice(id.length + 1) : null });
  };
  return (
    <section
      data-section={id}
      aria-label={sectionName(page, id)}
      className={`section ${kind} ${fields.scene ?? ''} ${picked?.section === id ? 'picked' : ''}`}
      style={{ height, transform: `translateY(${top}px)` }}
      onFocus={onEdit && pick}
      onClick={onEdit && pick}
    >
      {kind === 'header' && <><Scene /><h1>{line('title')}</h1><p className="intro">{line('body')}</p><p className="button">{line('button')}</p></>}
      {kind === 'note' && <><h2>{line('title')}</h2><p>{line('body')}</p></>}
      {kind === 'stalls' && <><h2>{line('title')}</h2><div className="three">{['stall1', 'stall2', 'stall3'].map(stall => <div key={stall}><h3>{line(stall)}</h3><p>{line(`${stall}About`)}</p></div>)}</div></>}
      {kind === 'quote' && <><blockquote>{line('text')}</blockquote><p>{line('by')}</p></>}
      {kind === 'details' && <><h2>{line('title')}</h2><div className="three"><p>{line('when')}</p><p>{line('where')}</p><p>{line('price')}</p></div></>}
    </section>
  );
}
