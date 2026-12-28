import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { Switch } from '../switch';
import { clamp, cornersOf, fitInto, flatPose, matrixOf, POSE_KEYS, spreadTags, type Pose, type Size } from './pose';
import { ORIGINAL_SHEET } from './sheets';

export type StageSheet = {
  id: string;
  name: string;
  /** Read out with the name, and shown as a small badge when it's an AI agent or a recording. */
  role: string;
  badge: string | null;
  color: string;
  icon: ReactNode;
  isOn: boolean;
  /** "Your sheet", "Ben’s sheet" or "6 others". */
  spoken: string;
  isBlank: boolean;
  content: ReactNode;
};

type Props = {
  sheets: readonly StageSheet[];
  /** The full size of a pulled-apart sheet, in page units. */
  sheet: Size;
  flatHeight: number;
  isApart: boolean;
  /** Which sheet is chosen, counted from the bottom. */
  front: number;
  isForward: boolean;
  isNarrow: boolean;
  hasLittleMotion: boolean;
  turn: number;
  tilt: number;
  /** Where the page was on screen when it was pulled apart, so the sheets start exactly there. */
  from: DOMRect;
  onTurn: (turn: number, tilt: number) => void;
  onPick: (sheet: string) => void;
  onPutDown: () => void;
  onSwitch: (sheet: string) => void;
  /** Called once the sheets are flat again. */
  onFlat: () => void;
};

const DRAG_STARTS_AFTER = 6;
const TAG_ABOVE_CORNER = 22;
const rightmost = (a: readonly [number, number], b: readonly [number, number]) => (b[0] > a[0] ? b : a);
export const MOST_TURN = 80;
export const MOST_TILT = 74;
const STIFFNESS = { settling: 150, dragging: 520 };
const LONGEST_FRAME_S = 0.05;
const STEP_S = 1 / 120;

type Drag = { x: number; y: number; turn: number; tilt: number; slide: number; moved: boolean; pointer: number };

/** Draws the sheets in 3D and handles turning, choosing and sliding them. It knows nothing about changes or people. */
export function Stage(props: Props) {
  const { sheets, sheet, flatHeight, isApart, front, isForward, isNarrow, hasLittleMotion, turn, tilt, from, onTurn, onPick, onPutDown, onSwitch, onFlat } = props;
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const [pointedAt, setPointedAt] = useState<number | null>(null);
  const [slide, setSlide] = useState(0);
  const drag = useRef<Drag | null>(null);
  const tagWidth = isNarrow ? 142 : 210;

  useLayoutEffect(() => {
    const measure = () => setSize({ width: stage.current!.clientWidth, height: stage.current!.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => setSlide(0), [front, isForward]);

  const { goals, tagTops } = useMemo((): { goals: Pose[]; tagTops: number[] } => {
    if (!size.width) return { goals: [], tagTops: [] };
    if (!isApart) {
      const scale = Math.min(size.width / sheet.width, 1);
      return { goals: sheets.map(() => ({ ...flatPose(), scale, x: size.width / 2, y: (sheet.height / 2) * scale })), tagTops: [] };
    }
    const gap = (sheets.length > 6 ? 185 : 250) * (isNarrow ? 1.45 : 1);
    const isBeside = isForward && !isNarrow;
    const pile = (roomAbove: number | null) => {
      const poses = sheets.map(({ id }, i): Pose => {
        const makesRoom = roomAbove !== null && i > roomAbove;
        return { ...flatPose(), tilt, turn, height: i * gap + (makesRoom ? gap * 0.7 : 0), paper: id === ORIGINAL_SHEET ? 1 : 0 };
      });
      fitInto(poses, sheet, isBeside ? { x: 24, y: 40, width: size.width * 0.4, height: size.height - 80 } : { x: 16, y: 22, width: size.width - tagWidth - (isNarrow ? 22 : 76), height: size.height - 44 });
      return poses;
    };
    // Tags stay where they are while the sheets spread, or they would slip out from under the pointer.
    const tagTops = pile(null).map(pose => cornersOf(matrixOf(pose, sheet), sheet).reduce(rightmost)[1] - TAG_ABOVE_CORNER);
    const poses = pile(isForward ? null : pointedAt);
    if (isForward) {
      poses.forEach((pose, i) => i !== front && (pose.opacity = isNarrow ? 0 : 0.42));
      const forward = Object.assign(poses[front]!, flatPose(), { paper: 1 });
      if (isBeside) fitInto([forward], sheet, { x: size.width * 0.47, y: 24, width: size.width * 0.5, height: size.height - 48 });
      else {
        // On a phone the sheet fills the width and slides under your finger, so its words stay readable.
        forward.scale = (size.width - 28) / sheet.width;
        forward.x = size.width / 2;
        forward.y = (sheet.height / 2) * forward.scale + 14 - slide;
      }
    }
    return { goals: poses, tagTops };
  }, [size, sheet.width, sheet.height, sheets.length, isApart, isNarrow, tagWidth, front, isForward, turn, tilt, pointedAt, slide]);

  const isDragging = () => drag.current?.moved ?? false;
  useSprings({ stage, goals, tagTops, sheet, size, tagWidth, isNarrow, hasLittleMotion, from, isDragging, onRest: () => !isApart && onFlat() });

  const mostSlide = isNarrow && isForward ? Math.max(0, (sheet.height * (size.width - 28)) / sheet.width + 28 - size.height) : 0;
  const onPointerDown = (event: PointerEvent) => {
    if (event.button || !isApart || (event.target as Element).closest('button')) return;
    drag.current = { x: event.clientX, y: event.clientY, turn, tilt, slide, moved: false, pointer: event.pointerId };
  };
  const onPointerMove = (event: PointerEvent) => {
    const start = drag.current;
    if (!start) return;
    const [x, y] = [event.clientX - start.x, event.clientY - start.y];
    if (!start.moved) {
      if (Math.hypot(x, y) < DRAG_STARTS_AFTER) return;
      start.moved = true;
      stage.current!.setPointerCapture(start.pointer);
    }
    if (isForward) setSlide(clamp(start.slide - y, 0, mostSlide));
    else onTurn(clamp(start.turn + x * 0.28, -MOST_TURN, MOST_TURN), clamp(start.tilt - y * 0.16, 0, MOST_TILT));
  };
  const onPointerUp = (event: PointerEvent) => {
    const start = drag.current;
    drag.current = null;
    if (!start || start.moved) return;
    const tapped = (event.target as Element).closest<HTMLElement>('[data-sheet]')?.dataset.sheet;
    if (isForward && (!tapped || tapped === sheets[front]!.id)) onPutDown();
    else if (tapped) onPick(tapped);
  };

  return (
    <div
      ref={stage}
      className={`stage ${isApart ? 'apart' : ''} ${isForward ? 'forward' : ''} ${isNarrow ? 'phone' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (drag.current = null)}
    >
      {sheets.map(({ id, color, isOn, isBlank, content, spoken }, i) => (
        <div
          key={id}
          data-sheet={id}
          className={`sheet ${id === ORIGINAL_SHEET ? 'original' : ''} ${isOn ? '' : 'out'} ${i === front && isApart ? 'front' : ''}`}
          style={{ '--author': color, width: sheet.width, height: isApart ? sheet.height : flatHeight, zIndex: isForward && i === front ? 50 : i } as CSSProperties}
          aria-hidden={!isForward || i !== front}
        >
          <div className="paper" />
          <div className="edge" />
          <div className={`page ${isNarrow ? 'narrow' : ''}`} style={{ width: sheet.width, height: '100%' }}>{content}</div>
          {isBlank && isApart && <p className="blank">{spoken}. Nothing on it yet.</p>}
        </div>
      ))}
      <svg className="leads" aria-hidden="true">{sheets.map(({ id, color }) => <path key={id} style={{ stroke: color }} />)}</svg>
      <ul className="tags" aria-label="Sheets" inert={!isApart || isForward}>
        {sheets.map(({ id, name, role, badge, color, icon, isOn, spoken }, i) => (
          <li
            key={id}
            className={`tag ${isOn ? '' : 'is-off'} ${i === front ? 'chosen' : ''}`}
            style={{ '--author': color, width: tagWidth } as CSSProperties}
            onPointerEnter={event => event.pointerType === 'mouse' && setPointedAt(i)}
            onPointerLeave={() => setPointedAt(null)}
          >
            <button type="button" className="pick" aria-label={`Bring ${spoken} forward. ${name}${badge ? ` ${badge}` : `. ${role}`}${isOn ? '' : '. Switched off'}`} onClick={() => onPick(id)} onFocus={() => setPointedAt(i)} onBlur={() => setPointedAt(null)}>
              {icon}
              <span>{name}</span>
              {badge && <> <i>{badge}</i></>}
            </button>
            {id !== ORIGINAL_SHEET && <Switch on={isOn} label={`Show ${spoken}`} flip={() => onSwitch(id)} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

type Springs = {
  stage: React.RefObject<HTMLDivElement | null>;
  goals: readonly Pose[];
  /** Where each name tag would like to be, before they're spread apart. */
  tagTops: readonly number[];
  sheet: Size;
  size: Size;
  tagWidth: number;
  isNarrow: boolean;
  hasLittleMotion: boolean;
  from: DOMRect;
  isDragging: () => boolean;
  onRest: () => void;
};

/**
 * Moves every sheet toward its goal and writes straight to the page, without going through React.
 * A new goal takes over from wherever the sheets are, so nothing jumps or has to finish first.
 */
function useSprings({ stage, goals, tagTops, sheet, size, tagWidth, isNarrow, hasLittleMotion, from, isDragging, onRest }: Springs) {
  const poses = useRef<Pose[]>([]);
  const speeds = useRef<Pose[]>([]);
  const tagPlaces = useRef<number[]>([]);
  const latestOnRest = useRef(onRest);
  useLayoutEffect(() => void (latestOnRest.current = onRest));

  useLayoutEffect(() => {
    if (!goals.length) return;
    const isFirst = poses.current.length === 0;
    const isNewPile = poses.current.length !== goals.length;
    if (isNewPile) {
      const box = stage.current!.getBoundingClientRect();
      const scale = from.width / sheet.width;
      const start = { ...flatPose(), scale, x: from.left - box.left + from.width / 2, y: from.top - box.top + (sheet.height / 2) * scale };
      poses.current = goals.map(goal => ({ ...(isFirst ? start : goal) }));
      speeds.current = goals.map(() => ({ ...flatPose(), scale: 0, opacity: 0 }));
      tagPlaces.current = [];
    }

    const draw = (tagsArrive: boolean) => {
      const sheetElements = stage.current!.querySelectorAll<HTMLElement>('.sheet');
      const tags = stage.current!.querySelectorAll<HTMLElement>('.tag');
      const leads = stage.current!.querySelectorAll('.leads path');
      const corners = poses.current.map((pose, i) => {
        const matrix = matrixOf(pose, sheet);
        const { style } = sheetElements[i]!;
        style.transform = matrix.toString();
        style.opacity = String(clamp(pose.opacity, 0, 1));
        style.setProperty('--paper', String(clamp(pose.paper, 0, 1)));
        return cornersOf(matrix, sheet).reduce(rightmost);
      });
      const tagLeft = size.width - tagWidth - (isNarrow ? 6 : 18);
      const topFirst = corners.map((_, i) => i).reverse();
      const tops = spreadTags(topFirst.map(i => tagTops[i] ?? corners[i]![1] - TAG_ABOVE_CORNER), size.height);
      topFirst.forEach((i, place) => {
        const before = tagPlaces.current[i] ?? tops[place]!;
        const top = before + (tops[place]! - before) * (tagsArrive ? 1 : 0.3);
        tagPlaces.current[i] = top;
        tags[i]!.style.transform = `translate(${tagLeft}px, ${top}px)`;
        leads[i]!.setAttribute('d', `M${corners[i]![0]} ${corners[i]![1]}L${tagLeft - 10} ${top + 22}H${tagLeft}`);
      });
    };

    if (hasLittleMotion) {
      poses.current = goals.map(goal => ({ ...goal }));
      draw(true);
      if (!isDragging()) stage.current!.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 180 });
      latestOnRest.current();
      return;
    }

    const stiffness = isDragging() ? STIFFNESS.dragging : STIFFNESS.settling;
    const damping = 2 * Math.sqrt(stiffness) * 0.92;
    let last = performance.now();
    let quietFrames = 0;
    let frame = requestAnimationFrame(function tick(now) {
      let left = Math.min(LONGEST_FRAME_S, Math.max(0, now - last) / 1000);
      last = now;
      for (; left > 0; left -= STEP_S) {
        const step = Math.min(left, STEP_S);
        goals.forEach((goal, i) => {
          const [pose, speed] = [poses.current[i]!, speeds.current[i]!];
          for (const key of POSE_KEYS) {
            speed[key] += ((goal[key] - pose[key]) * stiffness - speed[key] * damping) * step;
            pose[key] += speed[key] * step;
          }
        });
      }
      draw(false);
      const distance = Math.max(...goals.flatMap((goal, i) => POSE_KEYS.map(key => Math.abs(goal[key] - poses.current[i]![key]) * (key === 'scale' || key === 'opacity' || key === 'paper' ? 400 : 1))));
      quietFrames = distance < 0.4 ? quietFrames + 1 : 0;
      if (quietFrames < 12) frame = requestAnimationFrame(tick);
      else latestOnRest.current();
    });
    draw(isNewPile);
    return () => cancelAnimationFrame(frame);
  }, [goals, hasLittleMotion]);
}
