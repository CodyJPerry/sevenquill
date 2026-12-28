import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { readSketch, type Sketch } from '../../shared/blueprint/unfinished';
import type { Author } from '../../shared/changes';
import { Quill } from '../quill';
import './plan-sketch.css';

const PLANNER: Author = { id: '', name: '', role: 'agent', pigment: 3 };

/** A phone gets the whole layout in miniature, not one tall column it would have to scroll. */
const NARROWEST_PAGE = 720, SMALLEST = 0.32, LEAST_ROOM = 260, BELOW = 28;

/** Shrinks the drawing until all of it is on screen, so nobody misses the part being drawn. */
function fitToScreen(paper: HTMLElement, page: HTMLElement, given?: number) {
  const width = Math.max(paper.clientWidth, NARROWEST_PAGE);
  page.style.width = `${width}px`;
  const room = given ?? Math.max(LEAST_ROOM, window.innerHeight - (paper.getBoundingClientRect().top + window.scrollY) - BELOW);
  const scale = Math.min(paper.clientWidth / width, Math.max(SMALLEST, room / Math.max(1, page.offsetHeight)));
  page.style.transform = `translateX(${(paper.clientWidth - width * scale) / 2}px) scale(${scale})`;
  paper.style.height = `${page.offsetHeight * scale}px`;
}

/** Where a mark sits on the drawing, whatever is still moving into place. */
function placeOn(page: HTMLElement, mark: HTMLElement) {
  let left = 0, top = 0;
  for (let at: HTMLElement | null = mark; at && at !== page; at = at.offsetParent as HTMLElement | null) { left += at.offsetLeft; top += at.offsetTop; }
  return { left, top };
}

/** The app taking shape as it's being planned. Each panel, line and button appears when it's really been written. */
export function PlanSketch({ writing, isOver, room }: { writing: string; isOver: boolean; /** How tall it may be, when it isn't at the top of its page. */ room?: number }) {
  const sketch = useMemo(() => readSketch(writing), [writing]);
  const paper = useRef<HTMLDivElement>(null), page = useRef<HTMLDivElement>(null), quill = useRef<HTMLDivElement>(null), seen = useRef(new WeakSet<Element>());
  useLayoutEffect(() => {
    const fit = () => fitToScreen(paper.current!, page.current!, room);
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [sketch, room]);
  useEffect(() => {
    const fresh = [...page.current!.querySelectorAll<HTMLElement>('[data-ink]')].filter(mark => !seen.current.has(mark));
    for (const mark of fresh) seen.current.add(mark);
    const newest = fresh.at(-1);
    if (!newest || !quill.current) return;
    const { left, top } = placeOn(page.current!, newest);
    quill.current.style.transform = `translate(${left + Math.min(newest.offsetWidth, 160)}px, ${top + newest.offsetHeight}px)`;
    quill.current.style.opacity = '1';
  }, [sketch]);
  const actions = sketch.parts.flatMap(part => part.actions), written = actions.filter(({ isWritten }) => isWritten).length;
  const newest = sketch.parts.at(-1);
  return (
    <section className="plan" aria-label="The plan">
      <header>
        <h3>{isOver ? 'The plan wasn’t finished' : written ? 'Bringing it to life' : sketch.isProgramStarted ? 'Filling it with things to try' : newest ? `Sketching ${newest.title}` : 'Working out what it needs'}</h3>
        <p>{written ? `${written} of ${actions.length} buttons have their code.` : 'One plan for everyone. How it looks comes next, and each designer decides that alone.'}</p>
      </header>
      <div ref={paper} className="plan-paper" aria-hidden="true">
        <div ref={page} className="plan-page">
          <SketchView sketch={sketch} />
          {!isOver && <div ref={quill} className="plan-quill"><Quill author={PLANNER} size={54} /></div>}
        </div>
      </div>
    </section>
  );
}

/** The parts as plain shapes: what each one holds, and nothing about how it will look. */
export function SketchView({ sketch }: { sketch: Sketch }) {
  let drawn = 0;
  // A mark that changes gets a new key, so it's drawn again and the quill goes to it.
  const mark = (key: string, shape: string) => {
    const isInked = drawn++ < sketch.inked;
    return <i key={`${key}${isInked}`} data-ink="" className={isInked ? `${shape} inked` : shape} />;
  };
  return (
    <div className="sketch">
      {sketch.parts.map(({ id, title, size, shapes, actions }) => (
        <div key={id} className={`sketch-part ${size}`}>
          <b data-ink="">{title}</b>
          {shapes.map((shape, i) => (shape === 'rows' ? <div key={i} className="rows">{['a', 'b', 'c'].map(row => mark(row, 'row'))}</div> : mark(`${i}`, shape)))}
          {actions.length > 0 && <div className="buttons">{actions.map(({ name, isWritten }) => <i key={`${name}${isWritten}`} data-ink="" className={isWritten ? 'written' : ''} />)}</div>}
        </div>
      ))}
    </div>
  );
}
