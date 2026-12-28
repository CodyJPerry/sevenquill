import type { ChangeDraft, Role } from '../shared/changes';

type Performer = 'Sam' | 'Claude';
export type ScriptStep = { by: Performer; draft: ChangeDraft };

export const PERFORMERS: Record<Performer, Role> = { Sam: 'recorded-person', Claude: 'recorded-agent' };

const NOTE = 'lantern-note';
const set = (by: Performer, section: string, field: string, value: string): ScriptStep => ({ by, draft: { type: 'set', section, field, value } });

/** What the recorded collaborators do. It lives here so nobody can put words in their mouths. */
export const SCRIPT: readonly ScriptStep[] = [
  set('Sam', 'header', 'title', 'The Ember Fair'),
  set('Sam', 'header', 'scene', 'night'),
  set('Claude', 'header', 'body', 'Forty makers, one square, and a fire at every stall.'),
  { by: 'Sam', draft: { type: 'add', section: NOTE, text: { title: 'Bring a lantern', body: 'We switch off the street lights at six.' }, above: ['header'] } },
  set('Claude', NOTE, 'title', 'Bring a lantern, leave with a light'),
  set('Sam', 'details', 'when', 'Saturday, dusk to midnight'),
  set('Claude', 'header', 'title', 'One night, forty fires'),
  set('Claude', 'stalls', 'stall2About', 'Beeswax, poured while you wait.'),
  set('Sam', 'stalls', 'title', 'Forty stalls, all handmade'),
  { by: 'Claude', draft: { type: 'remove', section: 'quote' } },
  set('Sam', 'header', 'button', 'See the stalls'),
];

/** This much is on a new page from the start. The rest arrives while the visitor watches. */
export const ALREADY_PLAYED = 6;

/** A recorded change never lands on anything a real person has worked on. */
export function wouldDisturb({ draft }: ScriptStep, visitorChanges: readonly ChangeDraft[]): boolean {
  return visitorChanges.some(theirs => {
    if (theirs.section !== draft.section) return false;
    return draft.type !== 'set' || theirs.type === 'remove' || (theirs.type === 'set' && theirs.field === draft.field);
  });
}
