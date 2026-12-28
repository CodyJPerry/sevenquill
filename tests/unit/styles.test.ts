import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { CATALOG } from '../../src/shared/mix/catalog';
import { beliefOf } from '../../src/shared/mix/designers';

const CLIENT = join(import.meta.dirname, '../../src/client');
const read = (path: string) => readFileSync(join(CLIENT, path), 'utf8');
const classesIn = (css: string) => new Set(css.replace(/\/\*[\s\S]*?\*\//g, '').match(/(?<=\.)[a-z][\w-]*/g));

test('no class a block uses is styled by the screens around it', () => {
  const parts = readdirSync(join(CLIENT, 'blocks')).filter(name => name.endsWith('.tsx') && name !== 'gallery.tsx').map(name => read(`blocks/${name}`));
  const written = parts.flatMap(part => [...part.matchAll(/className="([^"]+)"/g)].flatMap(([, names]) => names!.split(' ')));
  const used = new Set([...written, ...classesIn(read('blocks/blocks.css')), ...Object.entries(CATALOG).flatMap(([kind, { layouts }]) => [`block-${kind}`, ...layouts])]);
  // A block's own outer class is the one name the screens may place.
  used.delete('block');
  for (const sheet of ['style.css', 'design/design-page.css']) expect([...classesIn(read(sheet))].filter(name => used.has(name)), sheet).toEqual([]);
});

test('a belief written to a designer reads naturally to a visitor', () => {
  const profile = { name: 'Ada', style: 'plain', view: 'You believe the page should breathe, so you write short lines. You keep it calm.' };
  expect(beliefOf(profile)).toBe('Believes the page should breathe, so writes short lines. Keeps it calm.');
});
