import { type KeyboardEvent, type RefObject, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { BlockKind } from '../../shared/mix/changes';
import { beliefOf, type Progress } from '../../shared/mix/designers';
import { PALETTES } from '../blocks/looks';
import { fit, FITTED, fitWidth, LINED_UP, OPEN, zoomAt } from './camera';
import { lineUp, openPage, PAGE_WIDTH, posterKey, posterWall, type Spot, spotKey, waitingKey } from './layout';
import type { Mixing } from './mixing';
import { fly, SheetBlock, unfold } from './sheet-block';
import { useCamera } from './use-camera';

const KEY_STEP = 90;
const KEY_ZOOM = 1.4;
const ARROWS: Record<string, readonly [number, number]> = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
const START = { x: 0, y: 0, scale: 1 };
/** A second click this soon was meant for the poster, not for the block it turned into. */
const DOUBLE_CLICK_MS = 400;

type Props = { mixing: Mixing; progress: Record<string, Progress>; kind: BlockKind | null; landing: RefObject<HTMLElement | null>; open: string | null; onOpen: (designer: string | null) => void };

/** A poster for each designer. Choosing one unfolds that whole page. Or one kind of block from everyone, on a surface you can move around. */
export function Wall({ mixing, progress, kind, landing, open, onOpen }: Props) {
  const { designers, sheets, request, isTaken, isOff, said } = mixing;
  const stage = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ width: 0, height: 0 });
  const [heights, setHeights] = useState<ReadonlyMap<string, number>>(new Map());
  const ids = useMemo(() => designers.map(({ id }) => id), [designers]);
  const { spots, box } = useMemo(() => {
    if (kind) return lineUp(ids, sheets, heights, kind);
    if (!view.width) return { spots: new Map<string, Spot>(), box: { x: 0, y: 0, width: 1, height: 1 } };
    return open ? openPage(open, ids, sheets, heights, view) : posterWall(ids, sheets, heights, view);
  }, [ids, sheets, heights, kind, open, view]);
  const { camera, isGliding, isTheirs, latest, move, moveByHand, handlers } = useCamera(stage, box, kind ? LINED_UP : open ? OPEN : FITTED);
  const { x, y, scale } = camera;

  useLayoutEffect(() => {
    const measureView = () => setView({ width: stage.current!.clientWidth, height: stage.current!.clientHeight });
    measureView();
    const resized = new ResizeObserver(measureView);
    resized.observe(stage.current!);
    return () => resized.disconnect();
  }, []);

  const showAll = useCallback((glide = true) => move(kind ? fitWidth(box, view) : START, glide), [move, kind, box, view]);
  // A new way of comparing always starts by showing all of it.
  const shown = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    const now = kind ?? open ?? 'posters';
    if (shown.current !== now) isTheirs.current = false;
    if (!isTheirs.current) showAll(shown.current !== undefined);
    shown.current = now;
  }, [kind, open, showAll, isTheirs]);

  const pieces = useRef(new Map<string, HTMLElement>());
  const [measurer] = useState(() => new ResizeObserver(entries => setHeights(before => {
    const after = new Map(before);
    for (const { target } of entries) after.set((target as HTMLElement).dataset.spot!, (target as HTMLElement).offsetHeight);
    return after;
  })));
  const measure = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    const key = element.dataset.spot!;
    pieces.current.set(key, element);
    measurer.observe(element);
    return () => {
      measurer.unobserve(element);
      pieces.current.delete(key);
    };
  }, [measurer]);

  /** Where each block was last, so one that's leaving fades where it stood. */
  const lastSpots = useRef<ReadonlyMap<string, Spot>>(new Map());
  const visible = useRef<{ keys: ReadonlySet<string>; open: string | null }>({ keys: new Set(), open: null });
  useLayoutEffect(() => {
    const before = visible.current;
    for (const [key, { x, y, width, order, hinge }] of spots) {
      const piece = pieces.current.get(key);
      if (!piece || !order || before.keys.has(key)) continue;
      // Blocks made while the page is already open don't wait their turn.
      unfold(piece, { x, y, scale: width / PAGE_WIDTH, order: before.open === open ? 0 : order, hinge: hinge! });
    }
    visible.current = { keys: new Set(spots.keys()), open };
    lastSpots.current = new Map([...lastSpots.current, ...spots]);
  }, [spots, open]);

  const openedAt = useRef(0);
  const goToPage = (designer: string | null) => {
    openedAt.current = performance.now();
    onOpen(designer);
  };
  const turn = (by: number) => goToPage(ids[(ids.indexOf(open!) + by + ids.length) % ids.length]!);
  const zoom = (by: number) => moveByHand(zoomAt(latest.current, by, { x: view.width / 2, y: view.height / 2 }, kind ? LINED_UP : OPEN), true);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const arrow = ARROWS[event.key];
    if (open && event.key === 'Escape') goToPage(null);
    else if (!kind && !open) return;
    else if (open && arrow?.[0] && latest.current.scale === 1) turn(-arrow[0]);
    else if (arrow) moveByHand({ scale: latest.current.scale, x: latest.current.x + arrow[0] * KEY_STEP, y: latest.current.y + arrow[1] * KEY_STEP }, true);
    else if (event.key === '+' || event.key === '=') zoom(KEY_ZOOM);
    else if (event.key === '-') zoom(1 / KEY_ZOOM);
    else if (event.key === '0') showAll();
    else return;
    event.preventDefault();
  };

  // Moving the wall redraws only its position. The blocks on it are kept until something on them changes.
  const actions = useRef({ mixing, goToPage, reach: (_: Spot) => {} });
  actions.current = { mixing, goToPage, reach: spot => { if (kind) moveByHand(fit({ ...spot, height: Math.min(spot.height, 1500) }, view), true); } };
  const sheetPieces = useMemo(() => designers.map(designer => {
    const { look = null, blocks = [] } = sheets[designer.id] ?? {};
    const poster = posterKey(designer.id, sheets);
    const isOpen = open === designer.id;
    const waiting = spots.get(waitingKey(designer.id));
    const doing = progress[designer.id]!;
    return (
      <article key={designer.id} aria-label={`${designer.name}’s page`} className={isOff(designer.id) ? 'off' : undefined}>
        {waiting && (
          <div className={waiting.isSmall ? 'waiting-poster tiny' : 'waiting-poster'} style={{ width: waiting.width, height: waiting.height, transform: `translate(${waiting.x}px, ${waiting.y}px)` }}>
            <b>{designer.name}</b><p>{doing === 'stopped' ? 'Nothing was finished.' : doing === 'waiting' ? 'Waiting to start' : 'Working on a first block'}</p>
          </div>
        )}
        {look && blocks.map(block => {
          const key = spotKey(designer.id, block.kind);
          const spot = spots.get(key);
          const { x, y, width } = spot ?? lastSpots.current.get(key) ?? { x: 0, y: 0, width: PAGE_WIDTH };
          const shrunk = width / PAGE_WIDTH;
          const state = [!spot && 'away', spot?.isSmall && 'small', !kind && isOpen && 'front', !kind && key !== poster && 'unfolds'].filter(Boolean).join(' ');
          return (
            <div key={block.kind} ref={measure} data-spot={key} className={`piece ${state}`} style={{ transform: `translate(${x}px, ${y}px) scale(${shrunk})`, ['--shrunk' as string]: kind ? 1 / 3 : shrunk }}>
              <SheetBlock {...{ designer, request, look, block }} isTaken={isTaken(block.ref)} isPoster={!kind && !isOpen}
                onReached={() => { if (spot) actions.current.reach(spot); }}
                onPress={(from, clicks) => {
                  const now = actions.current;
                  if (!kind && !isOpen) return now.goToPage(designer.id);
                  // The second half of a double-click still counts as one, however late a busy computer gets to it.
                  if (clicks > 1 || performance.now() - openedAt.current < DOUBLE_CLICK_MS) return;
                  if (now.mixing.isTaken(block.ref)) return now.mixing.putBack(block.kind);
                  fly(from, landing.current);
                  now.mixing.take(designer.id, block.kind, block.ref);
                }} />
            </div>
          );
        })}
      </article>
    );
  // `mixing` is made anew on every draw. What it draws here comes from these.
  }), [designers, sheets, progress, spots, kind, open, request, mixing.mix, measure]);

  const opened = designers.find(({ id }) => id === open);
  const glide = isGliding ? ' glide' : '';
  const label = kind ? 'The wall. Arrow keys move it, plus and minus zoom, and zero shows everything.' : opened ? `The wall, showing ${opened.name}’s page. Left and right change designer, plus and minus zoom, and Escape goes back.` : 'The wall. Choose a poster to open that page.';
  return (
    <div ref={stage} className={kind ? 'wall-stage' : 'wall-stage fitted'} role="group" tabIndex={0} aria-label={label} onKeyDown={onKeyDown} {...handlers}>
      {opened && !kind && (
        <div className="open-bar" style={{ left: Math.min(...[...spots.values()].filter(({ order }) => order !== undefined).map(spot => spot.x), 220) }}>
          <button onClick={() => goToPage(null)}>← All posters</button>
          <h3>{opened.name}<Doing progress={progress[opened.id]!} /></h3>
          <p>{beliefOf(opened)}</p>
          <button aria-label="Designer before" onClick={() => turn(-1)}>‹</button><button aria-label="Next designer" onClick={() => turn(1)}>›</button>
          <button aria-label="Zoom out" onClick={() => zoom(1 / 1.5)}>−</button><button aria-label="Zoom in" onClick={() => zoom(1.5)}>+</button>
        </div>
      )}
      <div className={`world${glide}`} style={{ transform: `translate(${x}px, ${y}px) scale(${scale})` }}>{sheetPieces}</div>
      {kind && (
        <ul className={`labels${glide}`} aria-label="Designers">{designers.map(({ id, name }) => {
          const spot = spots.get(spotKey(id, kind));
          const look = sheets[id]?.look;
          return spot && (
            <li key={id} style={{ transform: `translate(${x + spot.x * scale}px, ${y + spot.y * scale - 30}px)`, maxWidth: PAGE_WIDTH * scale }}>
              {look && <i style={{ background: PALETTES[look.palette]!.main }} />}{name}<Doing progress={progress[id]!} />
            </li>
          );
        })}</ul>
      )}
      <div aria-live="polite">{said && <p key={said} className="told">{said}</p>}</div>
      {kind && (
        <div className="zoom-buttons" role="group" aria-label="Zoom">
          <button aria-label="Zoom out" onClick={() => zoom(1 / 1.5)}>−</button><button onClick={() => { isTheirs.current = false; showAll(); }}>Show all</button><button aria-label="Zoom in" onClick={() => zoom(1.5)}>+</button>
        </div>
      )}
    </div>
  );
}

const DOING: Partial<Record<Progress, string>> = { waiting: 'waiting', working: 'working', stopped: 'stopped early' };
/** Finished is what everyone expects, so only the rest is worth a word. */
export const Doing = ({ progress }: { progress: Progress }) => (DOING[progress] ? <small className={progress}> {DOING[progress]}</small> : null);
