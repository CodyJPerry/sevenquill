import type { AppState, Typed } from '../../shared/blueprint/frame-messages';

/** What a sealed frame can be told about use. */
type Follower = { setState: (state: AppState) => void; setTyped: (part: string, fields: Typed) => void; reset: () => boolean };

/** One person's use of an app, shown by every version of it on the page. It stays in this browser. */
export class SharedUse {
  private state: AppState | null = null;
  private readonly typed = new Map<string, Typed>();
  private readonly frames = new Set<Follower>();

  add(frame: Follower) {
    this.frames.add(frame);
    if (this.state !== null) frame.setState(this.state);
    for (const [part, fields] of this.typed) frame.setTyped(part, fields);
  }
  remove(frame: Follower) { this.frames.delete(frame); }

  /** Everyone but the sender moves. An echo could arrive after a second quick press and undo it. */
  heard(from: Follower, state: AppState) {
    this.state = state;
    for (const frame of this.frames) if (frame !== from) frame.setState(state);
  }

  /** Half-typed words follow too, so changing designer never loses them. */
  heardTyping(from: Follower, part: string, fields: Typed) {
    this.typed.set(part, fields);
    for (const frame of this.frames) if (frame !== from) frame.setTyped(part, fields);
  }

  /** One version starts over and the rest follow it, so a random start is the same everywhere. */
  startOver() {
    for (const part of this.typed.keys()) for (const frame of this.frames) frame.setTyped(part, {});
    this.typed.clear();
    for (const frame of this.frames) if (frame.reset()) return;
  }
}
