import { LIMITS } from '../limits';
import { type Designer, type Profile, tidy } from '../mix/designers';
import type { AppChange, Worn } from './app-mix';
import type { Blueprint, Checked } from './blueprint';
import type { AppPlan } from './changes';
import type { Design } from './design';

/** Exactly which versions someone is looking at, each named by its change. Never the work itself. */
export type Choice = Record<Worn, string> & { parts: Record<string, string> };
/** A finished app, whole. It needs nothing from the page it was mixed on. */
export type MadeApp = AppPlan & Design & {
  name: string;
  request: string;
  /** Who made what, by name. */
  credits: Record<Worn, string> & { parts: Record<string, string> };
  /** Everyone credited, in the team's order. */
  designers: Profile[];
  at: number;
};
/** Where a page's finished app is. */
export type Made = { madeId: string; name: string; at: number };

const refuse = (reason: string) => ({ ok: false as const, reasons: [reason] });
const asObject = (raw: unknown) => (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;

/** Reads which versions someone wants to finish with. Every part has to be there, or the app would have a hole in it. */
export function readChoice({ parts }: Blueprint, raw: unknown): Checked<Choice> {
  const given = asObject(raw), named = asObject(given.parts);
  const isRef = (value: unknown): value is string => typeof value === 'string' && value !== '';
  const missing = parts.filter(({ id }) => !Object.hasOwn(named, id) || !isRef(named[id]));
  if (missing.length) return refuse(`Choose a ${missing[0]!.title} first.`);
  const { colors, type, shell } = given;
  if (!isRef(colors) || !isRef(type) || !isRef(shell)) return refuse('Choose colors, type and an arrangement first.');
  return { ok: true, value: { colors, type, shell, parts: Object.fromEntries(parts.map(({ id }) => [id, named[id] as string])) } };
}

/** Puts a finished app together from what this page's designers stored. `find` looks up a stored change by its `ref`. */
export function finishApp(rawName: unknown, plan: AppPlan, team: { request: string; designers: readonly Designer[] }, choice: Choice, find: (ref: string) => AppChange | null, at: number): Checked<MadeApp> {
  const name = tidy(rawName, LIMITS.app.nameLength);
  if (!name) return refuse('Give your app a name first.');
  const made = <T extends AppChange['type']>(ref: string, type: T) => { const change = find(ref); return change?.type === type ? change as Extract<AppChange, { type: T }> : null; };
  const colors = made(choice.colors, 'look'), type = made(choice.type, 'look'), shell = made(choice.shell, 'shell');
  const parts = plan.blueprint.parts.map(({ id }) => ({ id, change: made(choice.parts[id]!, 'part') }));
  if (!colors || !type || !shell || !parts.every(({ id, change }) => change?.part === id)) return refuse('Something in your app isn’t from this page’s designers.');
  const nameOf = (id: string) => team.designers.find(designer => designer.id === id)?.name ?? 'A designer';
  const authors = new Set([colors, type, shell, ...parts.map(({ change }) => change!)].map(({ author }) => author));
  const { display, text, radius } = type.look;
  return {
    ok: true,
    value: {
      ...plan, name, request: team.request, at,
      look: { ...colors.look, display, text, radius },
      shell: shell.css,
      parts: Object.fromEntries(parts.map(({ id, change }) => [id, change!.html])),
      credits: { colors: nameOf(colors.author), type: nameOf(type.author), shell: nameOf(shell.author), parts: Object.fromEntries(parts.map(({ id, change }) => [id, nameOf(change!.author)])) },
      designers: team.designers.filter(({ id }) => authors.has(id)).map(({ name, style, view }) => ({ name, style, view })),
    },
  };
}
