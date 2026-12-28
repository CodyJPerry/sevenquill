import type { Blueprint } from './blueprint/blueprint';
import type { Design } from './blueprint/design';

/** An app a real team designed earlier. A test checks every one against the same rules as a live build. */
export type SavedBuild = { request: string; blueprint: Blueprint; program: string; designs: (Design & { name: string; style: string; view: string })[] };

const FILES = {
  'headroom': () => import('../../samples/headroom.json'),
  'last-light': () => import('../../samples/last-light.json'),
  'lantern-room': () => import('../../samples/lantern-room.json'),
  'plot-week': () => import('../../samples/plot-week.json'),
  'potluck-pilot': () => import('../../samples/potluck-pilot.json'),
};
export type SavedName = keyof typeof FILES;
export const SAVED_NAMES = Object.keys(FILES) as SavedName[];

export async function loadSaved(name: string): Promise<SavedBuild | null> {
  if (!Object.hasOwn(FILES, name)) return null;
  return (await FILES[name as SavedName]()).default as unknown as SavedBuild;
}

/** What someone's copy begins with: one designer's whole design, and any parts they'd kept from others. */
export type Start = { base: string; parts: Record<string, string> };

export function readStart({ blueprint, designs }: SavedBuild, raw: unknown): Start | null {
  const { base, parts } = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const isDesigner = (name: unknown): name is string => designs.some(design => design.name === name);
  if (!isDesigner(base) || typeof parts !== 'object' || parts === null) return null;
  const kept = Object.entries(parts);
  if (!kept.every((entry): entry is [string, string] => blueprint.parts.some(({ id }) => id === entry[0]) && isDesigner(entry[1]))) return null;
  return { base, parts: Object.fromEntries(kept) };
}
