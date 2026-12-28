import type { Mix } from './build-mix';
import { CATALOG } from './catalog';
import { type BlockKind, type LookPart, type PersonDraft, type UnsentMixChange } from './changes';

/** The order blocks usually run down a page. A block picked for the first time lands in this order. */
export const USUAL_ORDER: readonly BlockKind[] = ['header', 'features', 'story', 'photo', 'steps', 'schedule', 'gallery', 'people', 'prices', 'promise', 'questions', 'contact'];

/** What to call one designer's block, after their name. */
export const BLOCK_NAMES: Readonly<Record<BlockKind, string>> = {
  header: 'header', features: 'features', story: 'story', photo: 'photo', steps: 'steps', schedule: 'schedule',
  gallery: 'gallery', people: 'people', prices: 'prices', promise: 'promise', questions: 'questions', contact: 'contact block',
};

/** The kinds that usually sit above this one, nearest first. */
export const usuallyAbove = (kind: BlockKind): BlockKind[] => USUAL_ORDER.slice(0, USUAL_ORDER.indexOf(kind)).reverse();

const isKind = (raw: unknown): raw is BlockKind => typeof raw === 'string' && Object.hasOwn(CATALOG, raw);

/**
 * Checks what a person sent and copies only what they may set. `find` looks up a stored change by its `ref`.
 * Editing and moving aren't offered yet, so they aren't accepted yet either.
 */
export function checkPersonDraft(raw: unknown, find: (ref: string) => UnsentMixChange | null): PersonDraft | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { type, version, above, part, kind } = raw as Record<string, unknown>;
  if (type === 'remove') return isKind(kind) ? { type, kind } : null;
  const source = typeof version === 'string' ? find(version) : null;
  if (!source) return null;
  if (type === 'pick-look') return source.type === 'look' && (part === 'colors' || part === 'type') ? { type, part, version: source.ref } : null;
  if (type !== 'pick' || source.type !== 'block' || !Array.isArray(above)) return null;
  const isAllowed = above.every(isKind) && !above.includes(source.kind) && new Set(above).size === above.length;
  return isAllowed ? { type, version: source.ref, above: [...above] } : null;
}

const listed = (names: readonly string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** Says in words what left your page and what came back, after a switch. `nameOf` turns a designer's ID into a name. */
export function describeSwitch(before: Mix, after: Mix, nameOf: (designer: string) => string): string {
  const missingFrom = (other: Mix) => ({ kind, agent }: Mix['blocks'][number]) => !other.blocks.some(block => block.kind === kind && block.agent === agent);
  const sentences = (blocks: Mix['blocks'], ending: string) => {
    const designers = [...new Set(blocks.map(({ agent }) => agent))];
    return designers.map(designer => `${nameOf(designer)}’s ${listed(blocks.filter(({ agent }) => agent === designer).map(({ kind }) => BLOCK_NAMES[kind]))} ${ending}.`);
  };
  const said = [...sentences(before.blocks.filter(missingFrom(after)), 'left your page'), ...sentences(after.blocks.filter(missingFrom(before)), 'came back')];
  const isRecolored = (['colors', 'type'] as const satisfies readonly LookPart[]).some(part => before.lookFrom[part] !== after.lookFrom[part]);
  if (isRecolored && before.look && after.look) said.push('Your page’s look changed.');
  return said.join(' ') || 'Nothing on your page changed.';
}
