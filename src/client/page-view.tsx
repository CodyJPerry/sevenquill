import { createContext, use, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { fieldKey, type Page } from '../shared/build-page';
import type { Author } from '../shared/changes';
import type { Section } from '../shared/page';
import { Scene } from './scene';

type Edit = (section: string, field: string, value: string) => void;
type Props = { page: Page; authors: Author[]; onEdit?: Edit };

const PageContext = createContext<Props | null>(null);

export function PageView(props: Props) {
  return (
    <PageContext value={props}>
      <div className="page">
        {props.page.order.map(id => <SectionView key={id} section={props.page.sections[id]!} />)}
      </div>
    </PageContext>
  );
}

function SectionView({ section }: { section: Section }) {
  const { id, kind, fields } = section;
  const line = (field: string, as: LineTag, className?: string) => <Line key={field} section={id} field={field} value={fields[field]!} as={as} className={className} />;
  return (
    <section data-section={id} className={`section ${kind} ${fields.scene ?? ''}`}>
      {kind === 'header' && <><Scene /><div className="header-text">{line('title', 'h1')}{line('body', 'p')}{line('button', 'span', 'button')}</div></>}
      {kind === 'note' && <>{line('title', 'h2')}{line('body', 'p')}</>}
      {kind === 'stalls' && <>{line('title', 'h2')}<div className="three">{['stall1', 'stall2', 'stall3'].map(stall => <div key={stall}>{line(stall, 'h3')}{line(`${stall}About`, 'p')}</div>)}</div></>}
      {kind === 'quote' && <>{line('text', 'blockquote')}{line('by', 'p', 'by')}</>}
      {kind === 'details' && <>{line('title', 'h2')}<div className="three">{line('when', 'p')}{line('where', 'p')}{line('price', 'p')}</div></>}
    </section>
  );
}

type LineTag = 'h1' | 'h2' | 'h3' | 'p' | 'span' | 'blockquote';

/** One line of text, edited in place. React never touches the text while someone is typing in it. */
function Line({ section, field, value, as: Tag, className = '' }: { section: string; field: string; value: string; as: LineTag; className?: string }) {
  const { page, authors, onEdit } = use(PageContext)!;
  const element = useRef<HTMLElement>(null);
  const textBefore = useRef('');
  const key = fieldKey(section, field);
  const author = authors.find(candidate => candidate.id === page.writtenBy[key]);

  useLayoutEffect(() => {
    const line = element.current!;
    if (document.activeElement !== line && line.textContent !== value) line.textContent = value;
  });

  const cancel = () => {
    element.current!.textContent = textBefore.current;
    element.current!.blur();
  };
  const finish = () => {
    const text = element.current!.textContent!.trim();
    // Untouched or emptied: show whatever the page says now, which may have changed while the line was open.
    element.current!.textContent = value;
    if (text && text !== textBefore.current) onEdit?.(section, field, text);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') cancel();
    if (event.key === 'Enter') {
      event.preventDefault();
      element.current!.blur();
    }
  };

  return (
    <Tag
      ref={(node: HTMLElement | null) => void (element.current = node)}
      data-line={key}
      className={`line ${className} ${author ? 'changed' : ''}`}
      style={author ? ({ '--author': author.color } as CSSProperties) : undefined}
      {...(onEdit && {
        contentEditable: 'plaintext-only',
        suppressContentEditableWarning: true,
        role: 'textbox',
        'aria-label': `Edit text: ${value}`,
        tabIndex: 0,
        spellCheck: false,
        onFocus: () => void (textBefore.current = element.current!.textContent!),
        onKeyDown,
        onBlur: finish,
      })}
    />
  );
}
