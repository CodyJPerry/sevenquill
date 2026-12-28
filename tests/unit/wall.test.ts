import { expect, test } from 'vitest';
import { type Camera, fit, fitWidth, keepFilled, keepInView, LINED_UP, OPEN, zoomAt } from '../../src/client/design/camera';
import { BAR_HEIGHT, lineUp, openPage, posterWall, type Spot, spotKey } from '../../src/client/design/layout';
import type { BlockKind } from '../../src/shared/mix/changes';
import type { DesignerSheet } from '../../src/shared/mix/sheet';

const VIEW = { width: 1100, height: 700 };
const onWall = ({ x, y, scale }: Camera, at: { x: number; y: number }) => ({ x: (at.x - x) / scale, y: (at.y - y) / scale });

test('zooming keeps what is under the pointer under the pointer, even at the limits', () => {
  const at = { x: 321, y: 123 };
  for (const by of [1.5, 0.5, 1000, 0.0001]) {
    const before = { x: -40, y: 25, scale: 0.3 };
    const after = zoomAt(before, by, at, LINED_UP);
    expect(onWall(after, at).x).toBeCloseTo(onWall(before, at).x);
    expect(onWall(after, at).y).toBeCloseTo(onWall(before, at).y);
    expect(after.scale).toBeGreaterThanOrEqual(LINED_UP.smallest);
    expect(after.scale).toBeLessThanOrEqual(LINED_UP.largest);
  }
});

test('fitting shows the whole box, wherever it is', () => {
  for (const box of [{ x: 0, y: -380, width: 16570, height: 7000 }, { x: 2780, y: 900, width: 1280, height: 600 }]) {
    const { x, y, scale } = fit(box, VIEW);
    expect(x + box.x * scale).toBeGreaterThanOrEqual(0);
    expect(y + box.y * scale).toBeGreaterThanOrEqual(0);
    expect(x + (box.x + box.width) * scale).toBeLessThanOrEqual(VIEW.width);
    expect(y + (box.y + box.height) * scale).toBeLessThanOrEqual(VIEW.height);
  }
  expect(fitWidth({ x: 0, y: 0, width: 4060, height: 90_000 }, VIEW).scale).toBeCloseTo((VIEW.width - 48) / 4060);
});

test('the wall can’t be lost off any edge', () => {
  const box = { x: 0, y: -380, width: 4060, height: 6000 };
  for (const [x, y] of [[1e6, 0], [-1e6, 0], [0, 1e6], [0, -1e6]] as const) {
    const kept = keepInView({ x, y, scale: 0.2 }, box, VIEW);
    expect(kept.x).toBeLessThan(VIEW.width);
    expect(kept.y + box.y * 0.2).toBeLessThan(VIEW.height);
    expect(kept.x + box.width * 0.2).toBeGreaterThan(0);
    expect(kept.y + (box.y + box.height) * 0.2).toBeGreaterThan(0);
  }
});

test('a page that fits the screen never shows past its edges', () => {
  for (const at of [{ x: 0, y: 0 }, { x: 1100, y: 700 }]) {
    const { x, y, scale } = keepFilled(zoomAt({ x: 0, y: 0, scale: 1 }, 2.5, at, OPEN), VIEW);
    expect(x).toBeLessThanOrEqual(0);
    expect(y + VIEW.height * scale).toBeGreaterThanOrEqual(VIEW.height);
  }
  expect(keepFilled(zoomAt({ x: 0, y: 0, scale: 1 }, 0.2, { x: 50, y: 50 }, OPEN), VIEW)).toEqual({ x: 0, y: 0, scale: 1 });
});

const KINDS: BlockKind[] = ['header', 'features', 'story', 'photo', 'steps', 'schedule', 'gallery', 'people', 'prices', 'promise', 'questions', 'contact'];
const LOOK = { palette: 'ember', type: 'classic', shape: 'soft', art: 'weave' };
const sheet = (...kinds: BlockKind[]): DesignerSheet => ({ look: LOOK, blocks: kinds.map(kind => ({ ref: kind, kind, layout: 'wide', words: {} })) });
const team = (count: number) => Array.from({ length: count }, (_, i) => `d${i}`);
/** Real blocks run from a slim promise to a header almost as tall as it is wide. */
const heightsFor = (ids: string[], seed = 1) => new Map(ids.flatMap((id, i) => KINDS.map((kind, k): [string, number] => [spotKey(id, kind), kind === 'header' ? 760 + ((i * 131 * seed) % 400) : 300 + ((i * 97 + k * 173 * seed) % 640)])));
const VIEWS = [VIEW, { width: 760, height: 620 }, { width: 1560, height: 900 }, { width: 420, height: 700 }];
const isInside = ({ x, y, width, height }: Spot, view: { width: number; height: number }) => x >= -0.5 && y >= -0.5 && x + width <= view.width + 0.5 && y + height <= view.height + 0.5;
const overlaps = (spots: Spot[]) => spots.flatMap((a, i) => spots.slice(i + 1).filter(b => a.x + a.width - 0.5 > b.x && b.x + b.width - 0.5 > a.x && a.y + a.height - 0.5 > b.y && b.y + b.height - 0.5 > a.y)).length;

test('any number of posters fits any window, each once, without overlapping', () => {
  for (let count = 1; count <= 24; count++) for (const view of VIEWS) {
    const ids = team(count);
    const { spots } = posterWall(ids, Object.fromEntries(ids.map(id => [id, sheet('header', 'contact')])), heightsFor(ids), view);
    const placed = [...spots.values()];
    expect(placed).toHaveLength(count);
    expect(placed.every(spot => isInside(spot, view))).toBe(true);
    expect(overlaps(placed)).toBe(0);
  }
});

test('a designer who hasn’t started still has a place on the wall', () => {
  const { spots } = posterWall(team(3), { d0: sheet('header'), d1: { look: LOOK, blocks: [] } }, new Map(), VIEW);
  expect([...spots.keys()].sort()).toEqual(['d0 header', 'd1 waiting', 'd2 waiting']);
});

test('an open page fits the window whole, keeps its shape, and never covers the waiting posters', () => {
  for (const count of [1, 3, 12, 24]) for (const size of [1, 2, 5, 8, 12]) for (const [seed, view] of VIEWS.slice(0, 3).entries()) {
    const ids = team(count);
    const sheets = Object.fromEntries(ids.map(id => [id, sheet(...KINDS.slice(0, size))]));
    const heights = heightsFor(ids, seed + 1);
    const { spots } = openPage('d0', ids, sheets, heights, view);
    const placed = [...spots.values()];
    const page = [...spots].filter(([key]) => key.startsWith('d0 '));
    expect(page).toHaveLength(size);
    expect(placed).toHaveLength(size + count - 1);
    expect(placed.every(spot => isInside(spot, view))).toBe(true);
    expect(overlaps(placed)).toBe(0);
    for (const [key, spot] of page) {
      expect(spot.height / spot.width).toBeCloseTo(heights.get(key)! / 1280);
      expect(spot.y).toBeGreaterThanOrEqual(BAR_HEIGHT - 0.5);
    }
  }
});

test('the poster you chose stays the biggest block on a wide screen', () => {
  const ids = team(12);
  const sheets = Object.fromEntries(ids.map((id, i) => [id, sheet('header', ...KINDS.slice(1 + (i % 4), 6 + (i % 4)), 'contact')]));
  for (const id of ids) {
    const page = [...openPage(id, ids, sheets, heightsFor(ids), VIEW).spots].filter(([key]) => key.startsWith(`${id} `));
    const sizes = page.map(([, { width, height }]) => width * height);
    expect(Math.max(...sizes)).toBe(sizes[0]);
  }
});

test('working out a wall or a page is quick', () => {
  const ids = team(24);
  const sheets = Object.fromEntries(ids.map(id => [id, sheet(...KINDS)]));
  const start = performance.now();
  posterWall(ids, sheets, heightsFor(ids), VIEW);
  openPage('d0', ids, sheets, heightsFor(ids), VIEW);
  const took = performance.now() - start;
  console.log(`24 posters and a 12-block page: ${took.toFixed(0)} ms`);
  expect(took).toBeLessThan(400);
});

test('lining up shows everyone who made that block once, and nothing overlaps', () => {
  const ids = team(12);
  const sheets = Object.fromEntries(ids.map((id, i) => [id, i === 3 ? sheet('header', 'contact') : sheet('header', 'prices', 'contact')]));
  for (const kind of ['header', 'prices'] as const) {
    const { spots, box } = lineUp(ids, sheets, heightsFor(ids), kind);
    expect(spots.size).toBe(kind === 'header' ? 12 : 11);
    expect(overlaps([...spots.values()])).toBe(0);
    expect(Math.max(...[...spots.values()].map(({ y, height }) => y + height))).toBeLessThanOrEqual(box.height);
  }
});
