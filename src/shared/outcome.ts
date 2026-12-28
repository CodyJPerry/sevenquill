import type { Page } from './build-page';
import { fieldKey } from './build-page';
import type { UnsentChange } from './changes';

/** Splits every change by what would happen to it if the page were published as it looks now. */
export function sortForPublishing<T extends UnsentChange>(changes: readonly T[], page: Page) {
  const kindOf = (change: T) => page.statuses.get(change.ref)?.kind;
  return {
    showing: changes.filter(change => kindOf(change) === 'showing'),
    covered: changes.filter(change => kindOf(change) === 'covered'),
    /** Switched off, or waiting for a section that isn't there. */
    held: changes.filter(change => kindOf(change) === undefined || kindOf(change) === 'waiting'),
  };
}

export const textOf = (change: UnsentChange, field: string): string | undefined => {
  if (change.type === 'set' && change.field === field) return change.value;
  return change.type === 'add' ? change.text[field as 'title' | 'body'] : undefined;
};

/** The change whose words show on each line, by `fieldKey`. A missing line shows the original's words. */
export function linesShowing(changes: readonly UnsentChange[], page: Page): Map<string, string> {
  const showing = new Map<string, string>();
  for (const change of changes) {
    const status = page.statuses.get(change.ref);
    if (!status || status.kind === 'waiting' || !page.sections[change.section]) continue;
    if (change.type === 'set') showing.set(fieldKey(change.section, change.field), change.ref);
    if (change.type === 'add') for (const field of Object.keys(change.text)) showing.set(fieldKey(change.section, field), change.ref);
  }
  return showing;
}
