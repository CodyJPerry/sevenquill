import { type PointerEvent, type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { type Box, type Camera, keepFilled, keepInView, LINED_UP, type Limits, zoomAt } from './camera';

type Point = { x: number; y: number };
/** Safari reports a trackpad pinch this way. Other browsers send a wheel event with Ctrl held. */
type GestureEvent = Event & { scale: number; clientX: number; clientY: number };

const DRAG_STARTS_AFTER_PX = 5;
const LINE_HEIGHT_PX = 16;

const middle = ([a, b]: Point[]): Point => ({ x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 });
const apart = ([a, b]: Point[]): number => Math.max(1, Math.hypot(a!.x - b!.x, a!.y - b!.y));

/** Moves and zooms the wall by mouse, trackpad and touch. */
export function useCamera(stage: RefObject<HTMLElement | null>, box: Box, limits: Limits) {
  const [{ camera, isGliding }, setView] = useState({ camera: { x: 0, y: 0, scale: 0.1 } as Camera, isGliding: false });
  /** Once someone has moved the wall, it stops moving itself. */
  const isTheirs = useRef(false);
  const latest = useRef(camera);
  const bounds = useRef({ box, limits });
  bounds.current = { box, limits };

  const move = useCallback((next: Camera, glide = false) => {
    const { clientWidth: width, clientHeight: height } = stage.current!;
    const { box: shown, limits: allowed } = bounds.current;
    latest.current = allowed === LINED_UP ? keepInView(next, shown, { width, height }) : keepFilled(next, { width, height });
    setView({ camera: latest.current, isGliding: glide });
  }, [stage]);
  const moveByHand = useCallback((next: Camera, glide = false) => {
    isTheirs.current = true;
    move(next, glide);
  }, [move]);

  // React can't stop the browser zooming the whole page, so these are added by hand.
  useEffect(() => {
    const element = stage.current!;
    const within = (event: { clientX: number; clientY: number }): Point => {
      const { left, top } = element.getBoundingClientRect();
      return { x: event.clientX - left, y: event.clientY - top };
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_HEIGHT_PX : 1;
      const { x, y, scale } = latest.current;
      if (event.ctrlKey || event.metaKey) moveByHand(zoomAt(latest.current, Math.exp(-event.deltaY * unit * 0.01), within(event), bounds.current.limits));
      else moveByHand({ scale, x: x - event.deltaX * unit, y: y - event.deltaY * unit });
    };
    let pinchedFrom = latest.current;
    const onGestureStart = (event: Event) => { event.preventDefault(); pinchedFrom = latest.current; };
    const onGesture = (event: Event) => { event.preventDefault(); moveByHand(zoomAt(pinchedFrom, (event as GestureEvent).scale, within(event as GestureEvent), bounds.current.limits)); };
    element.addEventListener('wheel', onWheel, { passive: false });
    element.addEventListener('gesturestart', onGestureStart);
    element.addEventListener('gesturechange', onGesture);
    return () => {
      element.removeEventListener('wheel', onWheel);
      element.removeEventListener('gesturestart', onGestureStart);
      element.removeEventListener('gesturechange', onGesture);
    };
  }, [stage, moveByHand]);

  const fingers = useRef(new Map<number, Point>());
  const grip = useRef<{ camera: Camera; points: Point[]; isMoving: boolean } | null>(null);
  const hasDragged = useRef(false);
  const pointOf = (event: PointerEvent): Point => {
    const { left, top } = stage.current!.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  };
  const regrip = (isMoving: boolean) => {
    grip.current = fingers.current.size ? { camera: latest.current, points: [...fingers.current.values()].slice(0, 2), isMoving } : null;
  };
  const release = (event: PointerEvent) => {
    if (!fingers.current.delete(event.pointerId)) return;
    hasDragged.current ||= !!grip.current?.isMoving;
    regrip(!!grip.current?.isMoving);
  };
  const handlers = {
    onPointerDown(event: PointerEvent) {
      if (event.button !== 0) return;
      if (!fingers.current.size) hasDragged.current = false;
      fingers.current.set(event.pointerId, pointOf(event));
      regrip(fingers.current.size > 1);
    },
    onPointerMove(event: PointerEvent) {
      if (!fingers.current.has(event.pointerId) || !grip.current) return;
      fingers.current.set(event.pointerId, pointOf(event));
      const { camera: from, points: [first, second] } = grip.current;
      const [now, other] = [...fingers.current.values()];
      if (second && other) {
        const start = middle([first!, second]);
        const end = middle([now!, other]);
        const zoomed = zoomAt(from, apart([now!, other]) / apart([first!, second]), start, bounds.current.limits);
        return moveByHand({ ...zoomed, x: zoomed.x + end.x - start.x, y: zoomed.y + end.y - start.y });
      }
      const [dx, dy] = [now!.x - first!.x, now!.y - first!.y];
      if (!grip.current.isMoving) {
        if (Math.hypot(dx, dy) < DRAG_STARTS_AFTER_PX) return;
        grip.current.isMoving = true;
        // Only now, so an ordinary click still reaches the block under it.
        stage.current!.setPointerCapture(event.pointerId);
      }
      moveByHand({ ...from, x: from.x + dx, y: from.y + dy });
    },
    onPointerUp: release,
    onPointerCancel: release,
    onClickCapture(event: { stopPropagation: () => void }) {
      if (hasDragged.current) event.stopPropagation();
      hasDragged.current = false;
    },
  };
  return { camera, isGliding, isTheirs, latest, move, moveByHand, handlers };
}
