import type { Section } from '../shared/page';
import { useLayout } from './layout';
import { SectionBody } from './section-body';

type Props = { sections: readonly Section[]; width: number; /** Describes the page when it's shown as a small picture. Missing means it's there to be read. */ label?: string };

/** The page with nothing around it: no names, no editing. */
export function FinishedPage({ sections, width, label }: Props) {
  const { layout, isNarrow } = useLayout();
  const height = sections.reduce((sum, { kind }) => sum + layout.heights[kind], 0);
  const scale = width / layout.width;
  let top = 0;
  return (
    <div className="finished" style={{ width, height: height * scale }} {...(label && { role: 'img', 'aria-label': label })}>
      <div className={`page ${isNarrow ? 'narrow' : ''}`} inert={label !== undefined} style={{ width: layout.width, height, transform: `scale(${scale})` }}>
        {sections.map(({ id, kind, fields }) => {
          const y = top;
          top += layout.heights[kind];
          return (
            <section key={id} className={`section ${kind} ${fields.scene ?? ''}`} style={{ height: layout.heights[kind], transform: `translateY(${y}px)` }}>
              <SectionBody kind={kind} line={field => <span className="line">{fields[field]}</span>} />
            </section>
          );
        })}
      </div>
    </div>
  );
}
