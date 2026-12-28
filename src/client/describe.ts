import type { ChangeStatus } from '../shared/build-page';
import type { Author, UnsentChange } from '../shared/changes';
import { nameOf, whose } from './people';
import { ORIGINAL } from '../shared/page';

type Known = { changes: readonly UnsentChange[]; authors: readonly Author[]; me: Author | null };

const LONGEST_QUOTE = 32;
const quote = (text: string) => `“${text.length > LONGEST_QUOTE ? `${text.slice(0, LONGEST_QUOTE - 1).trimEnd()}…` : text}”`;

function sectionName(id: string, changes: readonly UnsentChange[]): string {
  const original = ORIGINAL.find(section => section.id === id);
  if (original) return `the ${original.kind} section`;
  const added = changes.find(change => change.type === 'add' && change.section === id);
  return added?.type === 'add' ? `the note ${quote(added.text.title)}` : 'a note';
}

export function describeChange(change: UnsentChange, changes: readonly UnsentChange[]): string {
  switch (change.type) {
    case 'set':
      return change.field === 'scene' ? `Changed the scene to ${change.value}` : `Wrote ${quote(change.value)}`;
    case 'add':
      return `Added the note ${quote(change.text.title)}`;
    case 'move':
      return `Moved ${sectionName(change.section, changes)}`;
    case 'remove':
      return `Removed ${sectionName(change.section, changes)}`;
  }
}

/** Why a switched-on change can't be seen, or null when it can. */
export function describeReason(status: ChangeStatus, { changes, authors, me }: Known): string | null {
  if (status.kind === 'showing') return null;
  const ref = status.kind === 'covered' ? status.by : status.for;
  const cause = changes.find(change => change.ref === ref);
  if (!cause) return 'Waiting for a section that wasn’t saved';

  const isMine = cause.author === me?.id;
  const name = isMine ? 'you' : nameOf(authors, cause.author);
  const theirs = whose(authors, cause.author, me);
  if (cause.type === 'remove') return `${status.kind === 'covered' ? 'Covered' : 'Waiting'}: ${name} removed this section`;
  if (status.kind === 'covered') return `Covered by ${theirs} later ${cause.type === 'move' ? 'move' : `edit: ${describeChange(cause, changes)}`}`;
  return `Waiting for ${theirs} change, which is off: ${describeChange(cause, changes)}`;
}
