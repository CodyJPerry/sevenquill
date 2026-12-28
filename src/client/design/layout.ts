import type { BlockKind } from '../../shared/mix/changes';
import type { DesignerSheet } from '../../shared/mix/sheet';
import type { Box } from './camera';
import { across, down, fitTree, runs, type Shapes, type Tile, type Tree } from './mosaic';

/** Every block is drawn this wide, then shrunk into its spot. */
export const PAGE_WIDTH = 1280;
const GAP = 110;
const LINED_UP_GAP = 130;
/** Used until a block has been measured. */
const GUESSED_HEIGHT = 700;

type Size = { width: number; height: number };
type Sheets = Readonly<Record<string, DesignerSheet>>;
type Heights = ReadonlyMap<string, number>;
/** `order` and `hinge` say how a block swings open. `isSmall` is a poster waiting at the side. */
export type Spot = Tile & { order?: number; hinge?: 'left' | 'top'; isSmall?: boolean };
export type WallLayout = { spots: Map<string, Spot>; box: Box };

export const spotKey = (designer: string, kind: BlockKind) => `${designer} ${kind}`;
/** Where a designer's poster will go, until they've made one. */
export const waitingKey = (designer: string) => `${designer} waiting`;

/** A designer's poster is their header, or the first thing they made. */
export function posterKey(designer: string, sheets: Sheets): string {
  const first = sheets[designer]?.look && sheets[designer].blocks[0];
  return first ? spotKey(designer, first.kind) : waitingKey(designer);
}

const shapesFrom = (heights: Heights): Shapes => key => (heights.get(key) ?? GUESSED_HEIGHT) / PAGE_WIDTH;
const covered = (tiles: Iterable<Tile>) => [...tiles].reduce((total, { width, height }) => total + width * height, 0);
const narrowest = (tiles: Iterable<Tile>) => Math.min(...[...tiles].map(({ width }) => width));

/** Every block of one kind, lined up in columns. */
export function lineUp(designers: readonly string[], sheets: Sheets, heights: Heights, kind: BlockKind): WallLayout {
  const spots = new Map<string, Spot>();
  const makers = designers.filter(designer => sheets[designer]?.blocks.some(block => block.kind === kind));
  const columns = Math.max(1, Math.min(makers.length, makers.length <= 4 ? 2 : 3));
  const bottoms = Array.from({ length: columns }, () => 0);
  for (const designer of makers) {
    // Always the shortest column, so tall and short blocks pack without holes.
    const column = bottoms.indexOf(Math.min(...bottoms));
    const key = spotKey(designer, kind);
    const height = heights.get(key) ?? GUESSED_HEIGHT;
    spots.set(key, { x: column * (PAGE_WIDTH + GAP), y: bottoms[column]!, width: PAGE_WIDTH, height });
    bottoms[column]! += height + LINED_UP_GAP;
  }
  return { spots, box: { x: 0, y: 0, width: columns * (PAGE_WIDTH + GAP) - GAP, height: Math.max(GUESSED_HEIGHT, Math.max(...bottoms) - LINED_UP_GAP) } };
}

/** More posters than this, and trying every arrangement would take too long. */
const FEW = 12;

/** One poster for each designer, all in view. Of every way to break them into rows, keeps the one that fills the screen best. */
export function posterWall(designers: readonly string[], sheets: Sheets, heights: Heights, view: Size): WallLayout {
  const shapes = shapesFrom(heights);
  const area = { x: 0, y: 0, ...view };
  const posters = designers.map((designer): Tree => ({ tile: posterKey(designer, sheets) }));
  const [least, most] = posters.length <= FEW ? [1, 5] : [3, 7];
  let best: { score: number; tiles: Map<string, Tile> } | null = null;
  for (const rows of runs(posters, least, most)) {
    const trees = [down(...rows.map(row => across(...row)))];
    if (posters.length <= FEW) trees.push(across(...rows.map(column => down(...column))));
    for (const tree of trees) {
      const tiles = fitTree(tree, area, shapes);
      if (!tiles) continue;
      const score = covered(tiles.values()) / (view.width * view.height) + (0.6 * narrowest(tiles.values())) / view.width;
      if (!best || score > best.score) best = { score, tiles };
    }
  }
  return { spots: best?.tiles ?? new Map(), box: area };
}

/** Kept clear above an open page, for whose it is. */
export const BAR_HEIGHT = 60;
const STRIP_WIDTH = 104;
const TALLEST_WAITING = 76;
const PER_STRIP = 14;

/** One designer's whole page, folded out to fit the screen. Everyone else's poster waits in a strip at the side. */
export function openPage(open: string, designers: readonly string[], sheets: Sheets, heights: Heights, view: Size): WallLayout {
  const shapes = shapesFrom(heights);
  const spots = new Map<string, Spot>();

  const strips = Math.ceil(designers.length / PER_STRIP);
  const perStrip = Math.ceil(designers.length / strips);
  const cell = { width: STRIP_WIDTH - (strips - 1) * 24, height: Math.min(TALLEST_WAITING, view.height / perStrip) };
  designers.forEach((designer, i) => {
    if (designer === open) return;
    const key = posterKey(designer, sheets);
    const width = Math.min(cell.width - 6, (cell.height - 5) / shapes(key));
    const x = Math.floor(i / perStrip) * cell.width + (cell.width - width) / 2;
    spots.set(key, { x, y: (i % perStrip) * cell.height + 2, width, height: width * shapes(key), isSmall: true });
  });

  const left = strips * cell.width + 6;
  const area = { x: left, y: BAR_HEIGHT, width: view.width - left - 10, height: view.height - BAR_HEIGHT - 10 };
  const { look, blocks = [] } = sheets[open] ?? {};
  const [poster, ...rest] = look ? blocks.map((block): { tile: string } => ({ tile: spotKey(open, block.kind) })) : [{ tile: waitingKey(open) }];
  const row = (parts: Tree[]) => across(...parts);
  const trees = runs([poster!, ...rest], 1, blocks.length || 1).map(columns => ({ tree: across(...columns.map(column => down(...column))), tops: columns.map(([top]) => top!.tile) }));
  // The poster on the left with a few blocks under it, and the rest in short rows beside it.
  for (let under = 0; under < rest.length; under++) {
    for (const beside of runs(rest.slice(under), 1, 3)) for (const below of runs(rest.slice(0, under), 1, 2)) {
      trees.push({ tree: across(down(poster!, ...below.map(row)), down(...beside.map(row))), tops: [poster!.tile, rest[under]!.tile] });
    }
  }
  // Or the poster across the top, with rows below, which suits a tall window.
  for (const below of runs(rest, 1, 3)) trees.push({ tree: down(poster!, ...below.map(row)), tops: [] });

  let best: { score: number; tiles: Map<string, Tile>; tops: string[] } | null = null;
  for (const { tree, tops } of trees) {
    const tiles = fitTree(tree, area, shapes);
    if (!tiles) continue;
    // Fill the space, make no block tiny, and keep the poster someone just chose the biggest thing there.
    const size = ({ width, height }: Tile) => width * height;
    const rival = Math.max(0, ...[...tiles].filter(([key]) => key !== poster!.tile).map(([, tile]) => size(tile)));
    const score = covered(tiles.values()) / size(area) + (1.2 * narrowest(tiles.values())) / area.width - Math.max(0, rival / size(tiles.get(poster!.tile)!) - 0.8);
    if (!best || score > best.score) best = { score, tiles, tops };
  }
  [...(best?.tiles ?? [])].forEach(([key, tile], order) => spots.set(key, { ...tile, order, hinge: best!.tops.includes(key) ? 'left' : 'top' }));
  return { spots, box: { x: 0, y: 0, ...view } };
}
