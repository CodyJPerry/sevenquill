import { fieldKey, type Page } from '../../shared/build-page';
import type { Author, UnsentChange } from '../../shared/changes';

/** A sheet is named by its author's ID, or by one of these. */
export const ORIGINAL_SHEET = 'original';
export const SHARED_SHEET = 'shared';

const PEOPLE_WITH_OWN_SHEET = 6;

/** Chosen when the page is pulled apart and kept until it's put back, so sheets never shuffle while you look. */
export type Groups = { own: readonly string[]; shared: readonly string[] };

/** Past six people, you and the five who wrote most recently keep a sheet each. Everyone else shares one. */
export function groupPeople(authors: readonly Author[], changes: readonly UnsentChange[], me: string | null): Groups {
  const ids = authors.map(author => author.id);
  const mineOnTop = (list: string[]) => [...list.filter(id => id !== me), ...list.filter(id => id === me)];
  if (ids.length <= PEOPLE_WITH_OWN_SHEET) return { own: mineOnTop(ids), shared: [] };
  const lastWrote = (id: string) => (id === me ? Infinity : changes.findLastIndex(change => change.author === id));
  const recent = new Set([...ids].sort((a, b) => lastWrote(b) - lastWrote(a)).slice(0, PEOPLE_WITH_OWN_SHEET));
  return { own: mineOnTop(ids.filter(id => recent.has(id))), shared: ids.filter(id => !recent.has(id)) };
}

/** Bottom to top. Opening the shared sheet gives its people a sheet each, and the first group shares one instead. */
export function sheetsOf({ own, shared }: Groups, sharedIsOpen: boolean): string[] {
  if (!shared.length) return [ORIGINAL_SHEET, ...own];
  return sharedIsOpen ? [ORIGINAL_SHEET, ...shared, SHARED_SHEET] : [ORIGINAL_SHEET, SHARED_SHEET, ...own];
}

/** Whose work a sheet carries. The original carries nobody's. */
export function peopleOn(sheet: string, groups: Groups, sharedIsOpen: boolean): readonly string[] {
  if (sheet === ORIGINAL_SHEET) return [];
  if (sheet === SHARED_SHEET) return sharedIsOpen ? groups.own : groups.shared;
  return [sheet];
}

export type SheetContent = {
  /** One change for each line these people wrote, by `fieldKey`. */
  lines: ReadonlyMap<string, UnsentChange>;
  added: ReadonlySet<string>;
  /** By section. */
  moves: ReadonlyMap<string, UnsentChange>;
  removals: ReadonlyMap<string, UnsentChange>;
  isBlank: boolean;
};

/** What to draw on a sheet. When someone changed a line more than once, the version showing is drawn, or else the latest. */
export function contentOf(people: readonly string[], changes: readonly UnsentChange[], page: Page, showing: ReadonlyMap<string, string>): SheetContent {
  const lines = new Map<string, UnsentChange>();
  const moves = new Map<string, UnsentChange>();
  const removals = new Map<string, UnsentChange>();
  const added = new Set<string>();
  const isShowing = (change?: UnsentChange) => change !== undefined && page.statuses.get(change.ref)?.kind === 'showing';
  const keepBest = (map: Map<string, UnsentChange>, key: string, change: UnsentChange, isBest = isShowing(map.get(key)) && !isShowing(change)) => {
    if (!isBest) map.set(key, change);
  };

  const own = changes.filter(change => people.includes(change.author));
  for (const change of own) {
    if (change.type === 'move') keepBest(moves, change.section, change);
    if (change.type === 'remove') keepBest(removals, change.section, change);
    if (change.type === 'add') added.add(change.section);
    const fields = change.type === 'set' ? [change.field] : change.type === 'add' ? Object.keys(change.text) : [];
    for (const field of fields) {
      const key = fieldKey(change.section, field);
      keepBest(lines, key, change, showing.has(key) && showing.get(key) === lines.get(key)?.ref);
    }
  }
  return { lines, moves, removals, added, isBlank: own.length === 0 };
}
