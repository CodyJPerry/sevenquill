import { expect, test } from 'vitest';
import { buildMix } from '../../src/shared/mix/build-mix';
import { CATALOG } from '../../src/shared/mix/catalog';
import type { BlockKind, MixDraft, UnsentMixChange } from '../../src/shared/mix/changes';
import { describeSwitch, USUAL_ORDER, usuallyAbove } from '../../src/shared/mix/picking';

const by = (author: string, ref: string, draft: MixDraft): UnsentMixChange => ({ ...draft, ref, author });
const KINDS: BlockKind[] = ['header', 'story', 'prices', 'contact'];
const sheets = ['Ada', 'Bo'].flatMap(name => [
  by(name, `${name}-look`, { type: 'look', look: { palette: name, type: name, shape: name, art: name } }),
  ...KINDS.map(kind => by(name, `${name}-${kind}`, { type: 'block', kind, layout: 'wide', words: { title: name } })),
]);
const pick = (name: string, kind: BlockKind) => by('you', `pick-${name}-${kind}`, { type: 'pick', version: `${name}-${kind}`, above: usuallyAbove(kind) });
const mixOf = (picks: UnsentMixChange[], ...off: string[]) => buildMix([...sheets, ...picks], ({ author }) => !off.includes(author));
const said = (picks: UnsentMixChange[], from: string[], to: string[]) => describeSwitch(mixOf(picks, ...from), mixOf(picks, ...to), name => name);

test('the usual order covers every block once', () => {
  expect([...USUAL_ORDER].sort()).toEqual(Object.keys(CATALOG).sort());
});

test('blocks land in their usual order, whatever order they are picked in', () => {
  const picks = [pick('Ada', 'contact'), pick('Bo', 'prices'), pick('Ada', 'header'), pick('Bo', 'story')];
  expect(mixOf(picks).blocks.map(({ kind }) => kind)).toEqual(KINDS);
});

test('switching a designer off says what left and what came back, and back on says the reverse', () => {
  const picks = [pick('Ada', 'header'), pick('Bo', 'header'), pick('Bo', 'story'), pick('Bo', 'prices')];
  expect(said(picks, [], ['Bo'])).toBe('Bo’s header, story and prices left your page. Ada’s header came back.');
  expect(said(picks, ['Bo'], [])).toBe('Ada’s header left your page. Bo’s header, story and prices came back.');
});

test('it says when the look changes, and when nothing does', () => {
  const picks = [pick('Ada', 'header'), pick('Bo', 'story')];
  expect(said(picks, [], ['Ada'])).toBe('Ada’s header left your page. Your page’s look changed.');
  expect(said([pick('Ada', 'header')], [], ['Bo'])).toBe('Nothing on your page changed.');
});

test('the page knows whose colors and type it wears', () => {
  const picks = [pick('Ada', 'header'), by('you', 'wear', { type: 'pick-look', part: 'type', version: 'Bo-look' })];
  expect(mixOf(picks).lookFrom).toEqual({ colors: 'Ada', type: 'Bo' });
  expect(mixOf([]).lookFrom).toEqual({ colors: null, type: null });
});
