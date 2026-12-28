import { LIMITS } from '../limits';
import type { Blueprint } from './blueprint';
import type { Step } from './changes';
import type { Look } from './design';

/** `isBuilding` keeps a place for each part that isn't made yet. */
export type Mix = { look: Look; shell: string; parts: Record<string, string>; isBuilding?: boolean };
/** The app's state is the program's own, so everywhere else it's only text to pass along. */
export type AppState = string;

export type ToFrame =
  | { type: 'open'; blueprint: Blueprint; program: string }
  | { type: 'font'; name: string; weight: string; file: ArrayBuffer }
  | { type: 'mix'; mix: Mix }
  | { type: 'state'; state: AppState }
  | { type: 'reset' }
  /** What someone has typed into one part without sending it. Nothing for a field means it's back to how it started. */
  | { type: 'typed'; part: string; fields: Typed }
  /** Asks to be told once everything sent so far is drawn, in its own type. */
  | { type: 'settle' }
  /** What the designer is doing to one part this second. Null means nothing. */
  | { type: 'doing'; part: string | null; step: Step; text: string }
  /** Asks what the program gives each part. Only the helper needs it, to brief the designers. */
  | { type: 'sample' };

/** Unsent words, by the name of their field. */
export type Typed = Record<string, string>;

/** One part's spot on the frame's page, before it's shrunk to fit. */
export type Place = { part: string; x: number; y: number; width: number; height: number };

export type FromFrame =
  | { type: 'ready' }
  | { type: 'height'; height: number }
  /** Where each part is, so the page around the frame can offer it. */
  | { type: 'places'; places: Place[] }
  /** The person did something, and this is the app afterwards. */
  | { type: 'state'; state: AppState }
  | { type: 'typed'; part: string; fields: Typed }
  | { type: 'settled' }
  | { type: 'go'; top: number }
  | { type: 'sample'; shown: string }
  /** The program took too long and was stopped. The app is as it was before. */
  | { type: 'stopped'; action: string }
  /** The program can't run at all. */
  | { type: 'broken'; reason: string }
  | { type: 'problem'; reason: string };

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

function isPlace(raw: unknown): raw is Place {
  if (typeof raw !== 'object' || raw === null) return false;
  const { part, x, y, width, height } = raw as Record<string, unknown>;
  return typeof part === 'string' && part.length <= 24 && [x, y, width, height].every(size => isNumber(size) && size <= 20_000);
}

function readTyped(raw: unknown): Typed | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const fields = Object.entries(raw).filter((field): field is [string, string] => typeof field[1] === 'string');
  return Object.fromEntries(fields.slice(0, LIMITS.app.fieldsPerPart).map(([name, value]) => [name.slice(0, 40), value.slice(0, LIMITS.app.textLength)]));
}

/** Reads a message from a frame. A sealed frame can still send anything, so nothing is taken as given. */
export function readFromFrame(raw: unknown): FromFrame | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { type, height, top, state, action, reason, places, part, fields } = raw as Record<string, unknown>;
  if (type === 'ready' || type === 'settled') return { type };
  if (type === 'typed' && typeof part === 'string' && part.length <= 24) { const typed = readTyped(fields); return typed && { type, part, fields: typed }; }
  if (type === 'height' && isNumber(height)) return { type, height: Math.min(height, 20_000) };
  if (type === 'places' && Array.isArray(places)) return { type, places: places.slice(0, LIMITS.app.parts).filter(isPlace).map(({ part, x, y, width, height }) => ({ part, x, y, width, height })) };
  if (type === 'go' && isNumber(top)) return { type, top: Math.min(top, 20_000) };
  if (type === 'state' && typeof state === 'string') return { type, state };
  if (type === 'stopped' && typeof action === 'string') return { type, action: action.slice(0, 40) };
  if ((type === 'broken' || type === 'problem') && typeof reason === 'string') return { type, reason: reason.slice(0, 300) };
  return null;
}
