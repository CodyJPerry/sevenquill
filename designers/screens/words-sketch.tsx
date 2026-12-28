import { useMemo } from 'react';
import { SketchView } from '../../src/client/apps/plan-sketch';
import { sketchWords } from './sketch-words';

export function WordsSketch({ words }: { words: string }) {
  const sketch = useMemo(() => sketchWords(words), [words]);
  return (
    <div className="words-sketch" aria-hidden="true">
      <SketchView sketch={sketch} />
      <p>{sketch.parts.length ? 'Only your words so far. The real plan starts once you’ve met the team.' : 'Start typing, and the paper starts filling.'}</p>
    </div>
  );
}
