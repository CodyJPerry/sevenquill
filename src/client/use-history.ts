import { useEffect, useRef, useState } from 'react';

const STEP_MS = 750;
/** However many changes there are, replay never takes longer than this. A second under the promised 20, for slow devices. */
export const LONGEST_REPLAY_MS = 19_000;

export const stepLength = (steps: number) => Math.min(STEP_MS, LONGEST_REPLAY_MS / Math.max(1, steps));

/** Where I'm looking in the page's history. Only on my screen, and null means now. */
export function useHistory(total: number, onReplayed: () => void) {
  const [past, setPast] = useState<number | null>(null);
  const [isPlaying, setPlaying] = useState(false);
  const latest = useRef({ total, past, onReplayed });
  latest.current = { total, past, onReplayed };

  useEffect(() => {
    if (!isPlaying) return;
    const from = latest.current.past ?? 0;
    // Timed from the start, so a slow device skips steps instead of taking longer. Changes that arrive meanwhile aren't replayed.
    const steps = latest.current.total - from;
    const stepMs = stepLength(steps);
    const startedAt = performance.now();
    const timer = setInterval(() => {
      const done = Math.floor((performance.now() - startedAt) / stepMs);
      if (done <= steps) return setPast(from + done);
      setPlaying(false);
      setPast(null);
      latest.current.onReplayed();
    }, Math.min(stepMs, 50));
    return () => clearInterval(timer);
  }, [isPlaying]);

  return {
    past,
    isPlaying,
    goTo(position: number) {
      setPlaying(false);
      setPast(position >= total ? null : position);
    },
    backToNow() {
      setPlaying(false);
      setPast(null);
    },
    play() {
      if (past === null || past >= total) setPast(0);
      latest.current.past = past === null || past >= total ? 0 : past;
      setPlaying(true);
    },
    pause: () => setPlaying(false),
  };
}

/** One tick per change, or per handful of changes once there are too many to tell apart. A group takes the color of whoever wrote most of it. */
export function ticksFor(changes: readonly { author: string }[], most: number): { at: number; author: string }[] {
  const amount = Math.min(changes.length, most);
  const ticks = [];
  for (let tick = 0; tick < amount; tick++) {
    const end = Math.round(((tick + 1) * changes.length) / amount);
    const group = changes.slice(Math.round((tick * changes.length) / amount), end);
    const tally = new Map<string, number>();
    for (const { author } of group) tally.set(author, (tally.get(author) ?? 0) + 1);
    const [author] = [...tally].reduce((most, next) => (next[1] > most[1] ? next : most));
    ticks.push({ at: end, author });
  }
  return ticks;
}
