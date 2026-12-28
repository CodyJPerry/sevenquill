import type { Blueprint, Checked } from './blueprint';
import type { AppDraft } from './changes';
import type { Look } from './design';

/** What holds a mixed app together. Type brings its corners with it. */
export type Worn = 'colors' | 'type' | 'shell';

/** What a person may do: build the shared app. A version is the `ref` of the exact change a designer made. */
export type AppPick =
  /** Takes one part, or a whole design at once. */
  | { type: 'pick'; versions: readonly string[] }
  | { type: 'wear'; what: Worn; version: string }
  | { type: 'remove'; part: string };

export type AppChange = (AppDraft | AppPick) & { ref: string; author: string };
type Made<T extends AppDraft['type']> = Extract<AppChange, { type: T }>;

export type PickedPart = {
  designer: string;
  version: string;
  /** A later version by the same designer, or null. The app changes only when someone takes it. */
  newer: string | null;
};
export type AppMix = {
  /** Null when there's nothing to take a look from. */
  look: Look | null;
  shell: string;
  parts: Record<string, string>;
  picked: Record<string, PickedPart>;
  /** Which designer each of these comes from. */
  wornFrom: Record<Worn, string | null>;
  /** The exact version of each. */
  wornVersions: Record<Worn, string | null>;
};

const isMade = (change: AppChange | undefined): change is Made<AppDraft['type']> => change?.type === 'look' || change?.type === 'shell' || change?.type === 'part';

/** The one thing a designer's change is about. Two versions of the same thing can't be used together. */
const thingOf = (made: AppDraft) => (made.type === 'part' ? `part ${made.part}` : made.type);

/** Each designer's newest version of everything, by designer and then by thing. */
export function newestVersions(changes: readonly AppChange[]): Record<string, Record<string, string>> {
  const newest: Record<string, Record<string, string>> = {};
  for (const change of changes) if (isMade(change)) (newest[change.author] ??= {})[thingOf(change)] = change.ref;
  return newest;
}

/**
 * Builds the shared app from every change, in order. The latest pick of each thing wins.
 * Anything by a designer who's switched off is skipped, so the choice before it comes back. It only reads its inputs.
 */
export function buildAppMix(changes: readonly AppChange[], isOff: (designer: string) => boolean = () => false): AppMix {
  const made = new Map<string, Made<AppDraft['type']>>();
  /** What each designer had made by now, so a first pick brings the look it was seen in. */
  const soFar = new Map<string, { look?: Made<'look'>; shell?: Made<'shell'> }>();
  const parts = new Map<string, Made<'part'>>();
  const worn: { colors?: Made<'look'>; type?: Made<'look'>; shell?: Made<'shell'> } = {};
  const first: { look?: Made<'look'>; shell?: Made<'shell'> } = {};

  for (const change of changes) {
    if (isMade(change)) {
      made.set(change.ref, change);
      if (change.type !== 'part') soFar.set(change.author, { ...soFar.get(change.author), [change.type]: change });
      continue;
    }
    if (change.type === 'remove') { parts.delete(change.part); continue; }
    for (const version of change.type === 'pick' ? change.versions : [change.version]) {
      const source = made.get(version);
      if (!source || isOff(source.author)) continue;
      if (change.type === 'wear') {
        if (change.what === 'shell') { if (source.type === 'shell') worn.shell = source; }
        else if (source.type === 'look') worn[change.what] = source;
        continue;
      }
      if (source.type === 'part') parts.set(source.part, source);
      else if (source.type === 'shell') worn.shell = source;
      else worn.colors = worn.type = source;
      first.look ??= soFar.get(source.author)?.look;
      first.shell ??= soFar.get(source.author)?.shell;
    }
  }

  const newest = newestVersions(changes);
  // Until someone chooses, the app wears what its first part came in, so another pick never recolors it.
  const colors = worn.colors ?? first.look ?? worn.type, type = worn.type ?? first.look ?? worn.colors, shell = worn.shell ?? first.shell;
  const picked = Object.fromEntries([...parts].map(([id, part]): [string, PickedPart] => {
    const latest = newest[part.author]![thingOf(part)]!;
    return [id, { designer: part.author, version: part.ref, newer: latest === part.ref ? null : latest }];
  }));
  return {
    look: colors && type ? { ...colors.look, display: type.look.display, text: type.look.text, radius: type.look.radius } : null,
    shell: shell?.css ?? '',
    parts: Object.fromEntries([...parts].map(([id, { html }]) => [id, html])),
    picked,
    wornFrom: { colors: colors?.author ?? null, type: type?.author ?? null, shell: shell?.author ?? null },
    wornVersions: { colors: colors?.ref ?? null, type: type?.ref ?? null, shell: shell?.ref ?? null },
  };
}

const refuse = (reason: string) => ({ ok: false as const, reasons: [reason] });

/** Checks what a person sent and copies only what they may set. `find` looks up a stored change by its `ref`. */
export function readAppPick(blueprint: Blueprint, raw: unknown, find: (ref: string) => AppChange | null): Checked<AppPick> {
  const { type, versions, version, what, part } = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const madeBy = (ref: unknown) => { const change = typeof ref === 'string' ? find(ref) ?? undefined : undefined; return isMade(change) ? change : null; };
  if (type === 'remove') return blueprint.parts.some(({ id }) => id === part) ? { ok: true, value: { type, part: part as string } } : refuse('That part isn’t in this app.');
  if (type === 'wear') {
    const source = madeBy(version);
    if (!source || (what !== 'colors' && what !== 'type' && what !== 'shell') || source.type !== (what === 'shell' ? 'shell' : 'look')) return refuse('That isn’t a look or an arrangement from this page.');
    return { ok: true, value: { type, what, version: source.ref } };
  }
  // A look, an arrangement and one of each part is the most a pick can hold.
  if (type !== 'pick' || !Array.isArray(versions) || !versions.length || versions.length > blueprint.parts.length + 2) return refuse('That isn’t something you can put in this app.');
  const sources = versions.map(madeBy).filter(source => source !== null);
  if (sources.length !== versions.length || new Set(sources.map(thingOf)).size !== versions.length) return refuse('Every pick must be a different thing a designer on this page made.');
  return { ok: true, value: { type, versions: sources.map(({ ref }) => ref) } };
}
