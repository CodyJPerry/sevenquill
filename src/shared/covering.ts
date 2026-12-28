import { buildPage, type Page } from './build-page';
import type { UnsentChange } from './changes';

/** A line, or a whole section when `field` is null, where one person's work now hides another's. `under` is the newest change underneath. */
export type Cover = { section: string; field: string | null; over: string; under: UnsentChange };

export type Covers = {
  /** My work that others covered. */
  mine: Cover[];
  /** Others' work that arrived underneath mine. */
  theirs: Cover[];
};

const newestCovered = (changes: readonly UnsentChange[], page: Page, wanted: (change: UnsentChange) => boolean) =>
  changes.findLast(change => page.statuses.get(change.ref)?.kind === 'covered' && wanted(change));

const writes = (change: UnsentChange, section: string, field: string) =>
  change.section === section && (change.type === 'add' || (change.type === 'set' && change.field === field));

/** The change whose words now show on a line, or undefined when they're from the original page. */
export const versionShowing = (changes: readonly UnsentChange[], page: Page, section: string, field: string) =>
  changes.findLast(change => page.statuses.get(change.ref)?.kind !== 'waiting' && page.statuses.has(change.ref) && writes(change, section, field));

/** The newest version hidden under the words now showing on a line, if a person wrote it. */
export const versionUnder = (changes: readonly UnsentChange[], page: Page, section: string, field: string) =>
  newestCovered(changes, page, change => writes(change, section, field));

/**
 * What changed hands when `arrived` came in, for the page as I see it with my switches.
 * Work that was already hidden, or that I have switched off, is never mentioned.
 */
export function findCovers(changes: readonly UnsentChange[], arrived: ReadonlySet<string>, me: string, isOn: (change: UnsentChange) => boolean): Covers {
  const before = buildPage(changes.filter(change => !arrived.has(change.ref)), isOn);
  const after = buildPage(changes, isOn);
  const byRef = new Map(changes.map(change => [change.ref, change]));
  const covers = { mine: new Map<string, Cover>(), theirs: new Map<string, Cover>() };

  for (const change of changes) {
    const status = after.statuses.get(change.ref);
    if (status?.kind !== 'covered') continue;
    const cause = byRef.get(status.by)!;
    const isMine = change.author === me;
    const hidesOther = isMine ? cause.author !== me && arrived.has(cause.ref) && before.statuses.get(change.ref)?.kind === 'showing' : cause.author === me && arrived.has(change.ref);
    if (!hidesOther) continue;

    if (cause.type !== 'set' && cause.type !== 'remove') continue;
    const field = cause.type === 'set' ? cause.field : null;
    covers[isMine ? 'mine' : 'theirs'].set(`${change.section} ${field}`, { section: change.section, field, over: cause.author, under: change });
  }
  return { mine: [...covers.mine.values()], theirs: [...covers.theirs.values()] };
}
