/** Where the wall is and how big. A point on the wall appears at `x + point * scale`. */
export type Camera = { x: number; y: number; scale: number };
export type Box = { x: number; y: number; width: number; height: number };
type Size = { width: number; height: number };

export type Limits = { smallest: number; largest: number };
/** For blocks lined up at full size. */
export const LINED_UP: Limits = { smallest: 0.03, largest: 1 };
/** Posters already fit the screen, so there's nothing further out to see. */
export const FITTED: Limits = { smallest: 1, largest: 1 };
/** An open page fits too, but its small print may need a closer look. */
export const OPEN: Limits = { smallest: 1, largest: 4 };
const MARGIN = 24;
/** Room above the top row for its labels. */
const HEADROOM = 40;
/** Kept clear at the bottom for the zoom buttons. */
const FOOTROOM = 66;

const withinLimits = (scale: number, { smallest, largest }: Limits) => Math.min(largest, Math.max(smallest, scale));

/** Zooms so that whatever is under `at` stays under it. */
export function zoomAt({ x, y, scale }: Camera, by: number, at: { x: number; y: number }, limits: Limits): Camera {
  const next = withinLimits(scale * by, limits);
  return { scale: next, x: at.x - ((at.x - x) / scale) * next, y: at.y - ((at.y - y) / scale) * next };
}

/** Shows a whole box, centered. */
export function fit(box: Box, view: Size, largest = 0.8): Camera {
  const room = { width: Math.max(1, view.width - MARGIN * 2), height: Math.max(1, view.height - HEADROOM - FOOTROOM) };
  const scale = withinLimits(Math.min(room.width / box.width, room.height / box.height, largest), LINED_UP);
  return { scale, x: (view.width - box.width * scale) / 2 - box.x * scale, y: HEADROOM + (room.height - box.height * scale) / 2 - box.y * scale };
}

/** Fills the width and starts at the top, for reading. */
export function fitWidth(box: Box, view: Size, largest = 0.6): Camera {
  const scale = withinLimits(Math.min((view.width - MARGIN * 2) / box.width, largest), LINED_UP);
  return { scale, x: (view.width - box.width * scale) / 2 - box.x * scale, y: HEADROOM - box.y * scale };
}

/** For something that exactly fills the screen: never shows past its edges. */
export function keepFilled({ x, y, scale }: Camera, view: Size): Camera {
  return { scale, x: Math.min(0, Math.max(view.width * (1 - scale), x)), y: Math.min(0, Math.max(view.height * (1 - scale), y)) };
}

/** Stops the wall being pushed so far away that nothing is left on screen. */
export function keepInView(camera: Camera, box: Box, view: Size): Camera {
  const clamp = (at: number, start: number, length: number, room: number) => {
    const visible = Math.min(120, length * camera.scale);
    return Math.min(room - visible - start * camera.scale, Math.max(visible - (start + length) * camera.scale, at));
  };
  return { ...camera, x: clamp(camera.x, box.x, box.width, view.width), y: clamp(camera.y, box.y, box.height, view.height) };
}
