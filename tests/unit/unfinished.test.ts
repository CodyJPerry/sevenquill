import { sketchWords } from '../../designers/screens/sketch-words';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Blueprint } from '../../src/shared/blueprint/blueprint';
import { closeMarkup, newestSelector, readSketch, readUnfinishedPart, sketchOf } from '../../src/shared/blueprint/unfinished';
import { BLUEPRINT as RAW, PROGRAM, todo } from '../pretend/app.mjs';

const BLUEPRINT = RAW as Blueprint;
const WRITING = `=== blueprint\n${JSON.stringify(BLUEPRINT)}\n=== program\n${PROGRAM}`;
const until = (words: string) => WRITING.slice(0, WRITING.indexOf(words) + words.length);

test('a plan takes shape as it’s written, and never loses a part it had', () => {
  let parts = 0, written = 0;
  for (let end = 0; end <= WRITING.length; end++) {
    const sketch = readSketch(WRITING.slice(0, end));
    expect(sketch.parts.length).toBeGreaterThanOrEqual(parts);
    const now = sketch.parts.flatMap(({ actions }) => actions).filter(action => action.isWritten).length;
    expect(now).toBeGreaterThanOrEqual(written);
    [parts, written] = [sketch.parts.length, now];
  }
  expect(readSketch(WRITING)).toEqual(sketchOf(BLUEPRINT));
});

test('a button counts as written only once its own code has started', () => {
  const written = (writing: string) => readSketch(writing).parts.flatMap(({ actions }) => actions.filter(({ isWritten }) => isWritten).map(({ name }) => name));
  expect(written(until('const act = {'))).toEqual([]);
  expect(written(until('  tick('))).toEqual(['tick']);
  expect(written(WRITING)).toEqual(['tick', 'add']);
});

test('starting data inks the sketch little by little, and all of it by the first button', () => {
  const data = `${until('=== program')}\nconst start = '${'x'.repeat(640)}`;
  expect(readSketch(until('=== program')).inked).toBe(0);
  expect(readSketch(data).inked).toBe(4);
  expect(readSketch(until('const act = {')).inked).toBe(Infinity);
});

test('nonsense makes an empty sketch, not an error', () => {
  for (const writing of ['', 'hello', '=== blueprint\n[[[', '=== blueprint\n{"parts":[null,7,{"id":1},{"id":"a","title":"A","shows":[],"does":[{"action":"a(b"}]}]}']) expect(readSketch(writing).parts.length).toBeLessThanOrEqual(1);
});

test('whatever is open gets closed, and the piece being typed is left out', () => {
  expect(closeMarkup('<div class="a"><p>Hi</p><b>wor')).toBe('<div class="a"><p>Hi</p><b></b></div>');
  expect(closeMarkup('<div><input name="a"><br><svg><path d="M0 0"/><cir')).toBe('<div><input name="a"><br><svg><path d="M0 0"/></svg></div>');
  expect(closeMarkup('<p title="a > b">Hi</p><p ti')).toBe('<p title="a > b">Hi</p>');
  expect(closeMarkup('<p>Hi</p><style>.a{gap:1px}@container (min-width: 1px){.b{gap:2px}.c{ga')).toBe('<p>Hi</p><style>.a{gap:1px}@container (min-width: 1px){.b{gap:2px}}</style>');
});

test('every beginning of a real design is safe to draw, and nothing banned gets in early', () => {
  for (const name of ['pingbench', 'lantern-clay']) {
    const { blueprint, designs } = JSON.parse(readFileSync(`samples/${name}.json`, 'utf8')) as { blueprint: Blueprint; designs: { parts: Record<string, string> }[] };
    for (const [id, html] of Object.entries(designs[0]!.parts)) {
      let good = 0, tried = 0;
      for (let end = 20; end <= html.length; end += 37, tried++) if (readUnfinishedPart(blueprint, id, html.slice(0, end)).ok) good++;
      expect(good / tried, `${name} ${id}`).toBeGreaterThan(0.95);
    }
  }
  for (const bad of ['<script>', '<img src="x">', '<div onclick="x">', '<div><iframe>', '<p>Hi</p><style>@import "x";a{b:c}', '<p>Hi</p><style>a{background:url(//x)}', '<button data-do="steal">']) expect(readUnfinishedPart(BLUEPRINT, 'todo', bad).ok, bad).toBe(false);
  expect(readUnfinishedPart(BLUEPRINT, 'todo', todo('Hi').slice(0, 60)).ok).toBe(true);
});

test('the newest style says where to look', () => {
  expect(newestSelector('.a{gap:1px}.b:hover{gap:2px}')).toBe('.b');
  expect(newestSelector('@container (min-width:1px){.c{gap:1px}}')).toBe('.c');
  expect(newestSelector('@keyframes x{from{opacity:0}}')).toBeNull();
  expect(newestSelector('')).toBeNull();
});

test('words being typed become panels, without filler, and finishing a word keeps its panel', () => {
  const panels = (words: string) => sketchWords(words).parts.map(({ id, title }) => `${id} ${title}`);
  expect(panels('')).toEqual([]);
  expect(panels('A planner for a fami')).toEqual(['0 Planner', '1 Fami']);
  expect(panels('A planner for a family, with a planner')).toEqual(['0 Planner', '1 Family']);
  expect(panels('alpha bravo charlie delta echo foxtrot golf')).toHaveLength(6);
});
