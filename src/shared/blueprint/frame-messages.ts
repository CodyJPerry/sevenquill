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
  /** What the designer is doing to one part this second. Null means nothing. */
  | { type: 'doing'; part: string | null; step: Step; text: string }
  /** Asks what the program gives each part. Only the helper needs it, to brief the designers. */
  | { type: 'sample' };

/** One part's spot on the frame's page, before it's shrunk to fit. */
export type Place = { part: string; x: number; y: number; width: number; height: number };

export type FromFrame =
  | { type: 'ready' }
  | { type: 'height'; height: number }
  /** Where each part is, so the page around the frame can offer it. */
  | { type: 'places'; places: Place[] }
  /** The person did something, and this is the app afterwards. */
  | { type: 'state'; state: AppState }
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

/** Reads a message from a frame. A sealed frame can still send anything, so nothing is taken as given. */
export function readFromFrame(raw: unknown): FromFrame | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { type, height, top, state, action, reason, places } = raw as Record<string, unknown>;
  if (type === 'ready') return { type };
  if (type === 'height' && isNumber(height)) return { type, height: Math.min(height, 20_000) };
  if (type === 'places' && Array.isArray(places)) return { type, places: places.slice(0, LIMITS.app.parts).filter(isPlace).map(({ part, x, y, width, height }) => ({ part, x, y, width, height })) };
  if (type === 'go' && isNumber(top)) return { type, top: Math.min(top, 20_000) };
  if (type === 'state' && typeof state === 'string') return { type, state };
  if (type === 'stopped' && typeof action === 'string') return { type, action: action.slice(0, 40) };
  if ((type === 'broken' || type === 'problem') && typeof reason === 'string') return { type, reason: reason.slice(0, 300) };
  return null;
}
