import type { AgentDraft, PersonDraft, UnsentMixChange } from './changes';
import type { Designer, Profile, Progress } from './designers';

/** A stored change. The server sets `seq`, `author` and `at`. Never altered or deleted. */
export type MixChange = UnsentMixChange & { seq: number; at: number };

export type Team = { request: string; designers: Designer[]; progress: Record<string, Progress> };

/**
 * What a designer page accepts. Only the helper that made the page has its team key, and only it can speak for designers.
 * Everyone else can join and build the shared page.
 */
export type DesignMessage =
  /** Always first. `since` is the last change already here. A returning person sends the token they were given. */
  | { kind: 'hello'; since: number; key?: string; token?: string }
  /** Asks for a place on the page. Sent just before the first pick. */
  | { kind: 'join' }
  /** Puts the whole team on the page. Works once. */
  | { kind: 'team'; request: string; designers: Profile[] }
  | { kind: 'change'; ref: string; designer: string; draft: AgentDraft }
  /** A person's change names no author. The server knows whose connection it is. */
  | { kind: 'change'; ref: string; draft: PersonDraft }
  | { kind: 'progress'; designer: string; progress: Progress };

export type DesignAnswer =
  /** `you` is this person's ID, if they've joined before. */
  | { kind: 'welcome'; team: Team | null; you: string | null }
  | { kind: 'joined'; you: string; token: string }
  | { kind: 'join-refused'; reason: string }
  | { kind: 'changes'; changes: MixChange[] }
  /** Everything stored has been sent. */
  | { kind: 'ready' }
  | { kind: 'team'; team: Team }
  | { kind: 'progress'; designer: string; progress: Progress }
  | { kind: 'refused'; ref: string | null; reason: string; retryAfterMs?: number };

export const WRONG_KEY = 4403;
