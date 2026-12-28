/**
 * Fits blocks together with no holes and nothing cropped.
 * Tiles are nested in rows and columns. Every tile keeps its shape, so a group's height is always `slope * width + extra`,
 * and the widths that make neighbors end level can be worked out exactly.
 */
export type Tree = { tile: string } | { down: boolean; parts: readonly Tree[] };
export type Tile = { x: number; y: number; width: number; height: number };
/** A tile's height divided by its width. */
export type Shapes = (tile: string) => number;

export const TILE_GAP = 6;

export const down = (...parts: readonly Tree[]): Tree => ({ down: true, parts });
export const across = (...parts: readonly Tree[]): Tree => ({ down: false, parts });
const sum = (numbers: readonly number[]) => numbers.reduce((total, one) => total + one, 0);

export function heightRule(tree: Tree, shapes: Shapes): { slope: number; extra: number } {
  if ('tile' in tree) return { slope: shapes(tree.tile), extra: 0 };
  const rules = tree.parts.map(part => heightRule(part, shapes));
  const gaps = TILE_GAP * (rules.length - 1);
  if (tree.down) return { slope: sum(rules.map(({ slope }) => slope)), extra: sum(rules.map(({ extra }) => extra)) + gaps };
  const widthPerHeight = sum(rules.map(({ slope }) => 1 / slope));
  return { slope: 1 / widthPerHeight, extra: (sum(rules.map(({ slope, extra }) => extra / slope)) - gaps) / widthPerHeight };
}

export function placeTiles(tree: Tree, x: number, y: number, width: number, shapes: Shapes, tiles = new Map<string, Tile>()): Map<string, Tile> {
  const { slope, extra } = heightRule(tree, shapes);
  const height = slope * width + extra;
  if ('tile' in tree) return tiles.set(tree.tile, { x, y, width, height });
  for (const part of tree.parts) {
    const rule = heightRule(part, shapes);
    const partWidth = tree.down ? width : (height - rule.extra) / rule.slope;
    placeTiles(part, x, y, partWidth, shapes, tiles);
    if (tree.down) y += rule.slope * width + rule.extra + TILE_GAP;
    else x += partWidth + TILE_GAP;
  }
  return tiles;
}

/** Every way of cutting a list into runs, keeping its order. */
export function runs<T>(list: readonly T[], least: number, most: number): T[][][] {
  if (!list.length) return [[]];
  const all: T[][][] = [];
  for (let size = least; size <= Math.min(most, list.length); size++) {
    for (const rest of runs(list.slice(size), least, most)) all.push([list.slice(0, size), ...rest]);
  }
  return all;
}

/** Places a tree as large as it fits in an area, centered. `null` if there's no room for it. */
export function fitTree(tree: Tree, area: Tile, shapes: Shapes): Map<string, Tile> | null {
  const { slope, extra } = heightRule(tree, shapes);
  const width = Math.min(area.width, (area.height - extra) / slope);
  if (width <= 0) return null;
  const tiles = placeTiles(tree, area.x + (area.width - width) / 2, area.y + (area.height - slope * width - extra) / 2, width, shapes);
  return [...tiles.values()].every(tile => tile.width > 1) ? tiles : null;
}
