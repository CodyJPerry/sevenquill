import type { Shape, Sketch, SketchPart } from '../../src/shared/blueprint/unfinished';

const MOST_PANELS = 6, SHORTEST_WORD = 4;
const SHAPES: readonly Shape[][] = [['line', 'line'], ['number', 'line', 'line'], ['line', 'rows'], ['number', 'line'], ['rows'], ['line', 'number']];
const SIZES: readonly SketchPart['size'][] = ['bar', 'wide', 'narrow', 'narrow', 'wide', 'full'];
const FILLER = new Set(['that', 'with', 'about', 'from', 'what', 'this', 'something', 'keeping', 'small', 'little', 'which', 'where', 'when', 'people', 'their', 'your', 'website', 'tool', 'game']);

/** Turns the words so far into empty panels. It's only paper being laid out; the real plan starts later. */
export function sketchWords(words: string): Sketch {
  const said = [...new Set((words.toLowerCase().match(/[\p{L}\d]+/gu) ?? []).filter(word => word.length >= SHORTEST_WORD && !FILLER.has(word)))].slice(0, MOST_PANELS);
  return {
    name: '', isProgramStarted: false, inked: 0,
    // Named by place, so finishing a word changes its panel instead of drawing a new one.
    parts: said.map((word, i) => ({ id: `${i}`, title: word[0]!.toUpperCase() + word.slice(1), size: SIZES[i]!, shapes: SHAPES[i]!, actions: [{ name: 'press', isWritten: false }] })),
  };
}
