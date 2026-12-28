import { useEffect, useState } from 'react';
import type { NextRecorded } from '../shared/messages';

const WRITES_FOR_MS = 2_000;
const RESTS_FOR_MS = 2_500;

/**
 * Brings in the recorded work one line at a time, only while someone is watching the page.
 * The server decides what comes next, and never sends anything for a line a person is using.
 */
export function useRecording(next: NextRecorded | null, isWatching: boolean, play: () => void) {
  const [isPaused, setPaused] = useState(false);
  /** The recorded person about to finish a line. */
  const [writer, setWriter] = useState<NextRecorded | null>(null);
  const isPlaying = next !== null && isWatching && !isPaused;
  useEffect(() => {
    if (!isPlaying) return;
    const begin = setTimeout(() => setWriter(next), RESTS_FOR_MS);
    const finish = setTimeout(play, RESTS_FOR_MS + WRITES_FOR_MS);
    return () => {
      clearTimeout(begin);
      clearTimeout(finish);
      setWriter(null);
    };
  }, [next, isPlaying]);
  return { writer, isPaused, setPaused };
}
