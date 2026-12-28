import type { AgentDraft, UnsentMixChange } from './changes';
import type { Designer, Profile, Progress } from './designers';

/** A stored change. The server sets `seq`, `author` and `at`. Never altered or deleted. */
export type MixChange = UnsentMixChange & { seq: number; at: number };

export type Team = { request: string; designers: Designer[]; progress: Record<string, Progress> };

/** What a designer page accepts. Everything but `hello` needs the team key, which only the helper that made the page has. */
export type DesignMessage =
  /** Always first. `since` is the last change already here. */
  | { kind: 'hello'; since: number; key?: string }
  /** Puts the whole team on the page. Works once. */
  | { kind: 'team'; request: string; designers: Profile[] }
  | { kind: 'change'; ref: string; designer: string; draft: AgentDraft }
  | { kind: 'progress'; designer: string; progress: Progress };

export type DesignAnswer =
  | { kind: 'welcome'; team: Team | null }
  | { kind: 'changes'; changes: MixChange[] }
  /** Everything stored has been sent. */
  | { kind: 'ready' }
  | { kind: 'team'; team: Team }
  | { kind: 'progress'; designer: string; progress: Progress }
  | { kind: 'refused'; ref: string | null; reason: string; retryAfterMs?: number };

export const WRONG_KEY = 4403;
