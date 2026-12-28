import type { AppPlan, Doing } from './blueprint/changes';
import type { Choice, Made } from './blueprint/made-app';
import type { Designer, Profile, Progress } from './mix/designers';

/** A stored change. The server sets `seq`, `author` and `at`. Never altered or deleted. */
export type Stored<Draft> = Draft & { ref: string; author: string; seq: number; at: number };

export type Team = { request: string; designers: Designer[]; progress: Record<string, Progress> };

/**
 * What a page made by a team accepts. Only the helper that made the page has its team key, and only it can speak for designers.
 * Everyone else can look, and where the page allows it, join and pick.
 */
export type TeamMessage<TeamDraft, PersonDraft> =
  /** Always first. `since` is the last change already here. A returning person sends the token they were given. */
  | { kind: 'hello'; since: number; key?: string; token?: string }
  /** Asks for a place on the page. Sent just before the first pick. */
  | { kind: 'join' }
  /** Puts the whole team on the page. Works once. */
  | { kind: 'team'; request: string; designers: Profile[] }
  /** What everyone designs. Only app pages have one, and it works once. */
  | ({ kind: 'plan' } & AppPlan)
  | { kind: 'change'; ref: string; designer: string; draft: TeamDraft }
  /** A person's change names no author. The server knows whose connection it is. */
  | { kind: 'change'; ref: string; draft: PersonDraft }
  | { kind: 'progress'; designer: string; progress: Progress }
  | { kind: 'doing'; doing: Doing }
  /** Gives the app a name and its own link, or updates the one it has. Names versions, never work. */
  | { kind: 'finish'; name: string; choice: Choice };

export type TeamAnswer<Draft> =
  /** `you` is this person's ID, if they've joined before. */
  | { kind: 'welcome'; team: Team | null; you: string | null; plan: AppPlan | null; made: Made | null }
  | { kind: 'joined'; you: string; token: string }
  | { kind: 'join-refused'; reason: string }
  | { kind: 'changes'; changes: Stored<Draft>[] }
  /** Everything stored has been sent. */
  | { kind: 'ready' }
  | { kind: 'team'; team: Team }
  | ({ kind: 'plan' } & AppPlan)
  | { kind: 'progress'; designer: string; progress: Progress }
  /** What someone is doing this second. Passed along and never stored. */
  | { kind: 'doing'; doing: Doing }
  /** `isYours` only for whoever just finished it. */
  | { kind: 'made'; made: Made; isYours: boolean }
  | { kind: 'finish-refused'; reason: string }
  | { kind: 'refused'; ref: string | null; reason: string; retryAfterMs?: number };

export const WRONG_KEY = 4403;
