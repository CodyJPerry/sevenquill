/**
 * One person's choice of what to see. Only what's switched off is listed, so new changes start switched on.
 * A change keeps its own switch while its author's layer is off, and has it back when the layer returns.
 */
export type Switches = { authorsOff: readonly string[]; changesOff: readonly string[] };

export const ALL_ON: Switches = { authorsOff: [], changesOff: [] };

const flip = (list: readonly string[], item: string) => (list.includes(item) ? list.filter(other => other !== item) : [...list, item]);

export const flipAuthor = (switches: Switches, author: string): Switches => ({ ...switches, authorsOff: flip(switches.authorsOff, author) });
export const switchPeople = (switches: Switches, people: readonly string[], on: boolean): Switches => ({
  ...switches,
  authorsOff: [...switches.authorsOff.filter(author => !people.includes(author)), ...(on ? [] : people)],
});
export const flipChange = (switches: Switches, ref: string): Switches => ({ ...switches, changesOff: flip(switches.changesOff, ref) });

export function isSwitchedOn({ authorsOff, changesOff }: Switches): (change: { ref: string; author: string }) => boolean {
  const offAuthors = new Set(authorsOff);
  const offChanges = new Set(changesOff);
  return change => !offAuthors.has(change.author) && !offChanges.has(change.ref);
}
