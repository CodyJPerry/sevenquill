import type { AppState, Typed } from '../../shared/blueprint/frame-messages';

/** What a sealed frame can be told about use. */
type Follower = { setState: (state: AppState) => void; setTyped: (part: string, fields: Typed) => void; reset: () => boolean };

/** Where one person's use of an app is kept between pages. */
export type KeptUse = { load: () => string | null; save: (use: string) => void };

/** One person's use of an app, shown by every version of it on the page. It stays in this browser. */
export class SharedUse {
  private state: AppState | null = null;
  private readonly typed = new Map<string, Typed>();
  private readonly frames = new Set<Follower>();

  constructor(private readonly kept?: KeptUse) { this.recall(); }

  /** Picks up where another page left off. */
  recall() {
    const found = read(this.kept?.load() ?? null);
    if (!found) return;
    this.state = found.state;
    for (const [part, fields] of Object.entries(found.typed)) this.typed.set(part, fields);
    for (const frame of this.frames) this.bringUpToDate(frame);
  }
  /** Leaves it where another page will look. */
  keepIn(kept: KeptUse | undefined) { kept?.save(JSON.stringify({ state: this.state, typed: Object.fromEntries(this.typed) })); }

  add(frame: Follower) {
    this.frames.add(frame);
    this.bringUpToDate(frame);
  }
  remove(frame: Follower) { this.frames.delete(frame); }

  /** Everyone but the sender moves. An echo could arrive after a second quick press and undo it. */
  heard(from: Follower, state: AppState) {
    this.state = state;
    this.keepIn(this.kept);
    for (const frame of this.frames) if (frame !== from) frame.setState(state);
  }

  /** Half-typed words follow too, so changing designer never loses them. */
  heardTyping(from: Follower, part: string, fields: Typed) {
    this.typed.set(part, fields);
    this.keepIn(this.kept);
    for (const frame of this.frames) if (frame !== from) frame.setTyped(part, fields);
  }

  /** One version starts over and the rest follow it, so a random start is the same everywhere. */
  startOver() {
    for (const part of this.typed.keys()) for (const frame of this.frames) frame.setTyped(part, {});
    this.typed.clear();
    this.state = null;
    this.keepIn(this.kept);
    for (const frame of this.frames) if (frame.reset()) return;
  }

  private bringUpToDate(frame: Follower) {
    if (this.state !== null) frame.setState(this.state);
    for (const [part, fields] of this.typed) frame.setTyped(part, fields);
  }
}

function read(kept: string | null): { state: AppState | null; typed: Record<string, Typed> } | null {
  try {
    const { state, typed } = JSON.parse(kept ?? 'null') ?? {};
    return (state === null || typeof state === 'string') && typeof typed === 'object' && typed !== null ? { state, typed } : null;
  } catch {
    return null;
  }
}
