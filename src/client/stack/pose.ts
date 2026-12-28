/** Where a sheet sits: its place and size on screen, the turn of the whole pile, and its own height in the pile. */
export type Pose = {
  x: number;
  y: number;
  scale: number;
  tilt: number;
  turn: number;
  height: number;
  opacity: number;
  /** How solid the paper behind the writing is, from 0 to 1. */
  paper: number;
};
export const POSE_KEYS = ['x', 'y', 'scale', 'tilt', 'turn', 'height', 'opacity', 'paper'] as const satisfies readonly (keyof Pose)[];

export type Size = { width: number; height: number };
export type Box = { x: number; y: number; width: number; height: number };
type Point = readonly [x: number, y: number];

const CAMERA_DISTANCE = 4200;

export const flatPose = (): Pose => ({ x: 0, y: 0, scale: 1, tilt: 0, turn: 0, height: 0, opacity: 1, paper: 0 });
export const clamp = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value));

export function matrixOf(pose: Pose, sheet: Size): DOMMatrix {
  const perspective = new DOMMatrix();
  perspective.m34 = -1 / CAMERA_DISTANCE;
  return new DOMMatrix()
    .translateSelf(pose.x, pose.y)
    .scaleSelf(pose.scale, pose.scale, 1)
    .multiplySelf(perspective)
    .rotateAxisAngleSelf(1, 0, 0, pose.tilt)
    .rotateAxisAngleSelf(0, 0, 1, pose.turn)
    .translateSelf(0, 0, pose.height)
    .translateSelf(-sheet.width / 2, -sheet.height / 2);
}

/** The four corners of a sheet, in stage pixels. */
export function cornersOf(matrix: DOMMatrix, { width, height }: Size): Point[] {
  return ([[0, 0], [width, 0], [0, height], [width, height]] as const).map(([x, y]) => {
    const point = matrix.transformPoint({ x, y, z: 0, w: 1 });
    return [point.x / point.w, point.y / point.w];
  });
}

/** Scales and centers poses together, so every corner lands inside the box. */
export function fitInto(poses: readonly Pose[], sheet: Size, box: Box) {
  const corners = poses.flatMap(pose => cornersOf(matrixOf(pose, sheet), sheet));
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min(box.width / (right - left), box.height / (bottom - top), 1);
  const shiftX = box.x + (box.width - (right - left) * scale) / 2 - left * scale;
  const shiftY = box.y + (box.height - (bottom - top) * scale) / 2 - top * scale;
  for (const pose of poses) {
    pose.x = pose.x * scale + shiftX;
    pose.y = pose.y * scale + shiftY;
    pose.scale *= scale;
  }
}

const TAG_SPACING = 48;
const TAG_HEIGHT = 44;

/** Keeps name tags at least a finger apart and inside the stage, whatever the angle. Takes and returns tops, highest sheet first. */
export function spreadTags(wanted: readonly number[], stageHeight: number): number[] {
  const tops = [...wanted];
  for (let i = 1; i < tops.length; i++) tops[i] = Math.max(tops[i]!, tops[i - 1]! + TAG_SPACING);
  const lowest = stageHeight - TAG_HEIGHT - 6;
  const overflow = (tops.at(-1) ?? 0) - lowest;
  if (overflow > 0) for (let i = 0; i < tops.length; i++) tops[i]! -= overflow;
  for (let i = tops.length - 2; i >= 0; i--) tops[i] = Math.min(tops[i]!, tops[i + 1]! - TAG_SPACING);
  const above = 2 - (tops[0] ?? 2);
  return above > 0 ? tops.map(top => top + above) : tops;
}
