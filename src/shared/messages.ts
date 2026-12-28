import type { Author, Change, ChangeDraft } from './changes';
import type { Section } from './page';

/** Where a cursor is, relative to a section or a line in it, so it fits any screen size. x and y run from 0 to 1. */
export type CursorSpot = { section: string; field: string | null; x: number; y: number };

/** One line of the page. */
export type LineSpot = { section: string; field: string };

/** Everything the public page is given, and so everything it can reveal. */
export type PublicContent = { sections: Pick<Section, 'kind' | 'fields'>[] };

/** What is live now: which changes, by `seq`, and the public page's own ID. */
export type Published = { publicId: string; seqs: number[]; at: number; author: string };

/** What the recording does next. A null field means a whole section. */
export type NextRecorded = { author: string; section: string; field: string | null };

export type ClientMessage =
  /** Always first. `since` is the last change this browser has. */
  | { kind: 'hello'; since: number; token: string | null }
  /** An AI agent says so when it joins, and is labeled as one everywhere. */
  | { kind: 'join'; name: string; agent?: true }
  | { kind: 'change'; ref: string; draft: ChangeDraft }
  | { kind: 'cursor'; spot: CursorSpot | null }
  /** The line this person has open, never what they've typed in it. */
  | { kind: 'writing'; line: LineSpot | null }
  /** Puts exactly these stored changes on the public page. */
  | { kind: 'publish'; seqs: number[] }
  /** Asks for the next recorded change. The server decides what it is. */
  | { kind: 'play' };

export type ServerMessage =
  | { kind: 'welcome'; you: Author | null; authors: Author[]; published: Published | null }
  | { kind: 'changes'; changes: Change[] }
  /** Everything stored has been sent, so the browser can send what it still has. */
  | { kind: 'ready' }
  | { kind: 'joined'; you: Author; token: string }
  | { kind: 'join-refused'; reason: string }
  | { kind: 'author'; author: Author }
  /** With `retryAfterMs` the change is fine but early. Without it, the change will never be accepted. */
  | { kind: 'refused'; ref: string; reason: string; retryAfterMs?: number }
  | { kind: 'cursor'; author: string; spot: CursorSpot | null }
  | { kind: 'writing'; author: string; line: LineSpot | null }
  | { kind: 'published'; published: Published }
  | { kind: 'publish-refused'; reason: string }
  /** Null when there is nothing left to play, or someone else has joined. */
  | { kind: 'recording'; next: NextRecorded | null };

export const CLOSE_CODES = { badMessage: 4400, pageMissing: 4404, pageBusy: 4429 } as const;

/** Answered by the platform without waking a sleeping room. */
export const PING = 'ping';
export const PONG = 'pong';
