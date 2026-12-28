import type { BlockKind, Look } from '../../shared/mix/changes';
import { Art } from './art';
import './blocks.css';
import './fonts';
import { lookStyle } from './looks';
import { features, prices, schedule, steps } from './offering';
import { contact, header, photo, promise } from './opening';
import type { Layouts, Words } from './parts';
import { gallery, people, questions, story } from './telling';

/** In the order they usually run down a page. */
export const BLOCKS: Record<BlockKind, Layouts> = { header, features, story, photo, steps, schedule, gallery, people, prices, promise, questions, contact };

/** One block, drawn from its words, its layout and the page's look. Nothing about its look is stored with it. */
export function BlockView({ kind, layout, words, look, seed }: { kind: BlockKind; layout: string; words: Words; look: Look; seed: string }) {
  const art = (name = '') => <Art kind={look.art} seed={`${seed} ${kind} ${name}`} />;
  return <section className="block" style={lookStyle(look)}><div className={`block-${kind} ${layout}`}>{BLOCKS[kind][layout]!({ words, art })}</div></section>;
}
