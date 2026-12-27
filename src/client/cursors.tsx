import { useLayoutEffect, useState, type CSSProperties, type PointerEvent } from 'react';
import { fieldKey, type Page } from '../shared/build-page';
import type { Author } from '../shared/changes';
import type { CursorSpot } from '../shared/messages';
import { pigmentOf } from './pigments';
import { Quill } from './quill';

const clampToFraction = (value: number) => Math.min(1, Math.max(0, value));

/** Describes the pointer by the line or section under it, so it lands in the same place on any screen size. */
export function spotUnder(event: PointerEvent): CursorSpot | null {
  const target = event.target as Element;
  const section = target.closest<HTMLElement>('[data-section]');
  if (!section) return null;
  const line = target.closest<HTMLElement>('[data-line]');
  const box = (line ?? section).getBoundingClientRect();
  return {
    section: section.dataset.section!,
    field: line ? line.dataset.line!.slice(section.dataset.section!.length + 1) : null,
    x: clampToFraction((event.clientX - box.left) / box.width),
    y: clampToFraction((event.clientY - box.top) / box.height),
  };
}

type Props = { canvas: HTMLDivElement; cursors: Record<string, CursorSpot>; authors: Author[]; page: Page };

export function Cursors({ canvas, cursors, authors, page }: Props) {
  const [places, setPlaces] = useState<Record<string, { x: number; y: number }>>({});

  useLayoutEffect(() => {
    const measure = () => {
      const origin = canvas.getBoundingClientRect();
      const next: typeof places = {};
      for (const [author, spot] of Object.entries(cursors)) {
        const selector = spot.field ? `[data-line="${CSS.escape(fieldKey(spot.section, spot.field))}"]` : `[data-section="${CSS.escape(spot.section)}"]`;
        const box = canvas.querySelector(selector)?.getBoundingClientRect();
        if (box) next[author] = { x: box.left - origin.left + spot.x * box.width, y: box.top - origin.top + spot.y * box.height };
      }
      setPlaces(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    // Sections slide to a new place, so their lines are measured again once they arrive.
    canvas.addEventListener('transitionend', measure);
    return () => {
      observer.disconnect();
      canvas.removeEventListener('transitionend', measure);
    };
  }, [canvas, cursors, page]);

  return Object.entries(places).map(([id, { x, y }]) => {
    const author = authors.find(candidate => candidate.id === id);
    if (!author) return null;
    return (
      <span key={id} className="cursor" aria-hidden="true" data-cursor={author.name} style={{ '--author': pigmentOf(author).color, transform: `translate(${x}px, ${y}px)` } as CSSProperties}>
        <Quill author={author} size={30} />
        <b>{author.name}</b>
      </span>
    );
  });
}
