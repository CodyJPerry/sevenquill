import type { Author, Change, ChangeDraft } from './changes';

/** Where a cursor is, relative to a section or a line in it, so it fits any screen size. x and y run from 0 to 1. */
export type CursorSpot = { section: string; field: string | null; x: number; y: number };

export type ClientMessage =
  /** Always first. `since` is the last change this browser has. */
  | { kind: 'hello'; since: number; token: string | null }
  | { kind: 'join'; name: string }
  | { kind: 'change'; ref: string; draft: ChangeDraft }
  | { kind: 'cursor'; spot: CursorSpot | null };

export type ServerMessage =
  | { kind: 'welcome'; you: Author | null; authors: Author[] }
  | { kind: 'changes'; changes: Change[] }
  /** Everything stored has been sent, so the browser can send what it still has. */
  | { kind: 'ready' }
  | { kind: 'joined'; you: Author; token: string }
  | { kind: 'join-refused'; reason: string }
  | { kind: 'author'; author: Author }
  /** With `retryAfterMs` the change is fine but early. Without it, the change will never be accepted. */
  | { kind: 'refused'; ref: string; reason: string; retryAfterMs?: number }
  | { kind: 'cursor'; author: string; spot: CursorSpot | null };

export const CLOSE_CODES = { badMessage: 4400, pageMissing: 4404, pageBusy: 4429 } as const;

/** Answered by the platform without waking a sleeping room. */
export const PING = 'ping';
export const PONG = 'pong';
