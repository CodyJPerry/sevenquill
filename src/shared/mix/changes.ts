import type { Role } from '../changes';

/** A page has at most one block of each kind, so a kind also names a place on the page. */
export type BlockKind =
  | 'header' | 'features' | 'story' | 'steps' | 'prices' | 'promise'
  | 'questions' | 'contact' | 'gallery' | 'schedule' | 'people' | 'photo';

/** The header is always first when it's on the page, and can't be moved. */
export const FIRST_KIND: BlockKind = 'header';

export type Look = { palette: string; type: string; shape: string; art: string };

/** Colors bring their art with them, and type brings its corner shape. */
export type LookPart = 'colors' | 'type';

/** What an agent may do: add to its own sheet. A later block of the same kind is a newer version of it. */
export type AgentDraft =
  | { type: 'block'; kind: BlockKind; layout: string; words: Readonly<Record<string, string>> }
  | { type: 'look'; look: Look };

/** What a person may do: build the shared page. `version` is the `ref` of the exact agent change it's about. */
export type PersonDraft =
  /** Puts a block on the page. `above` lists the kinds above its spot, nearest first. It's used only if that kind isn't on the page yet. */
  | { type: 'pick'; version: string; above: readonly BlockKind[] }
  | { type: 'pick-look'; part: LookPart; version: string }
  | { type: 'set'; version: string; field: string; value: string }
  | { type: 'move'; kind: BlockKind; above: readonly BlockKind[] }
  | { type: 'remove'; kind: BlockKind };

export type MixDraft = AgentDraft | PersonDraft;

export type UnsentMixChange = MixDraft & { ref: string; author: string };

const AGENT_TYPES: ReadonlySet<MixDraft['type']> = new Set(['block', 'look']);

/** Agents only add to their own sheets, and people only build the page. Neither can do the other's part. */
export function mayMake(role: Role, type: MixDraft['type']): boolean {
  const isAgent = role === 'agent' || role === 'recorded-agent';
  return isAgent === AGENT_TYPES.has(type);
}
