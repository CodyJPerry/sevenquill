/** An invented AI designer, as everyone on the page sees them. */
export type Profile = { name: string; style: string; view: string };
export type Designer = Profile & { id: string };

/**
 * How a designer's work is going. `stopped` covers both failing and being cut off.
 * Only apps are measured: `flawed` means some parts didn't pass even after a repair, and `unchecked` that nobody could measure them.
 */
export type Progress = 'waiting' | 'working' | 'checking' | 'done' | 'flawed' | 'unchecked' | 'stopped';
const PROGRESS: readonly unknown[] = ['waiting', 'working', 'checking', 'done', 'flawed', 'unchecked', 'stopped'] satisfies Progress[];
export const isProgress = (value: unknown): value is Progress => PROGRESS.includes(value);
export const isUnfinished = (progress: Progress) => progress === 'waiting' || progress === 'working' || progress === 'checking';

export const PROFILE_LENGTHS = { name: 16, style: 60, view: 320 } as const;
export const REQUEST_LENGTH = 600;

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f\u2028\u2029]+/g;

/** One line of plain text, cut to fit. Empty if it isn't text. */
export const tidy = (raw: unknown, most: number): string => (typeof raw === 'string' ? raw.replace(CONTROL_CHARACTERS, ' ').trim().slice(0, most).trim() : '');

/** A designer's view is written to them. This is how it reads to everyone else. English only, like the instructions that ask for it. */
export const beliefOf = ({ view }: Profile): string =>
  view.replace(/^You believe (that )?/, 'Believes ').replace(/\b([Yy])ou (write|want|keep|let|ask|invite|use|lead)\b/g, (_, y: string, verb: string) => (y === 'Y' ? `${verb[0]!.toUpperCase()}${verb.slice(1)}s` : `${verb}s`));

export function checkProfile(raw: unknown): Profile | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { name, style, view } = raw as Record<string, unknown>;
  const profile = { name: tidy(name, PROFILE_LENGTHS.name), style: tidy(style, PROFILE_LENGTHS.style), view: tidy(view, PROFILE_LENGTHS.view) };
  return profile.name && profile.style && profile.view ? profile : null;
}
