import type { CSSProperties, ReactNode } from 'react';
import type { BlockKind, Look } from '../../shared/mix/changes';
import { Art } from './art';
import { lookStyle } from './looks';

type Words = Readonly<Record<string, string>>;
type Parts = { words: Words; art: ReactNode };

/** Short titles are set huge and long ones smaller, so every title fills its space on purpose. */
const fit = (text: string) => (text.length <= 16 ? 1 : text.length <= 30 ? 0.82 : text.length <= 48 ? 0.66 : 0.54);
/** One size for every price in a row, set by the longest price and how many columns share the width. */
const fitPrices = (items: { price: string }[]) => Math.min(1, 4 / Math.max(...items.map(({ price }) => price.length))) * (items.length > 3 ? 0.74 : 1);
const Title = ({ children, as: Tag = 'h2' }: { children: string; as?: 'h1' | 'h2' }) => <Tag className="title" style={{ '--fit': fit(children) } as CSSProperties}>{children}</Tag>;
const Button = ({ children }: { children: string }) => <span className="action">{children}</span>;

/** Repeated words are numbered lines: item1Title, item1Price, item1Body, item2Title and so on. */
function itemsOf(words: Words) {
  const items = [];
  for (let i = 1; words[`item${i}Title`]; i++) items.push({ title: words[`item${i}Title`]!, price: words[`item${i}Price`] ?? '', body: words[`item${i}Body`] ?? '' });
  return items;
}

const header: Record<string, (parts: Parts) => ReactNode> = {
  /** Art edge to edge, with the words on a sheet laid over it. */
  cover: ({ words, art }) => <>{art}<div className="card"><p className="name">{words.name}</p><Title as="h1">{words.title!}</Title><p className="lead">{words.body}</p><Button>{words.action!}</Button></div></>,
  /** A tall window of art beside a tall column of words. */
  window: ({ words, art }) => <><div className="side"><p className="name">{words.name}</p><Title as="h1">{words.title!}</Title><div className="foot"><p className="lead">{words.body}</p><Button>{words.action!}</Button></div></div>{art}</>,
  /** The title runs the full width like a front page, above a wide strip of art. */
  masthead: ({ words, art }) => <><div className="top"><p className="name">{words.name}</p><Button>{words.action!}</Button></div><Title as="h1">{words.title!}</Title>{art}<p className="lead">{words.body}</p></>,
};

const story: Record<string, (parts: Parts) => ReactNode> = {
  /** Read like a letter: one narrow column with a large first letter. */
  letter: ({ words }) => <div className="page"><Title>{words.title!}</Title><p className="long">{words.body}</p></div>,
  /** Art and words share a dark spread. */
  spread: ({ words, art }) => <>{art}<div className="side"><Title>{words.title!}</Title><p className="long">{words.body}</p></div></>,
  /** The words themselves are the picture. */
  statement: ({ words }) => <><Title>{words.title!}</Title><p className="long">{words.body}</p></>,
};

const prices: Record<string, (parts: Parts) => ReactNode> = {
  /** A cafe menu: name, dotted line, price. */
  menu: ({ words }) => <><Title>{words.title!}</Title><ul>{itemsOf(words).map(item => <li key={item.title}><div className="row"><h3>{item.title}</h3><i /><b className="price">{item.price}</b></div><p>{item.body}</p></li>)}</ul></>,
  /** Torn-off tickets, each a different color. */
  tickets: ({ words }) => <><Title>{words.title!}</Title><ul>{itemsOf(words).map(item => <li key={item.title}><b className="price">{item.price}</b><div><h3>{item.title}</h3><p>{item.body}</p></div></li>)}</ul></>,
  /** Prices as the largest thing on the page. */
  board: ({ words }) => <><Title>{words.title!}</Title><ul style={{ '--price-fit': fitPrices(itemsOf(words)) } as CSSProperties}>{itemsOf(words).map(item => <li key={item.title}><b className="price">{item.price}</b><h3>{item.title}</h3><p>{item.body}</p></li>)}</ul></>,
};

export const BLOCKS: Partial<Record<BlockKind, Record<string, (parts: Parts) => ReactNode>>> = { header, story, prices };

/** One block, drawn from its words, its layout and the page's look. Nothing about its look is stored with it. */
export function BlockView({ kind, layout, words, look, seed }: { kind: BlockKind; layout: string; words: Words; look: Look; seed: string }) {
  return (
    <section className="block" style={lookStyle(look)}>
      <div className={`${kind} ${layout}`}>{BLOCKS[kind]![layout]!({ words, art: <Art kind={look.art} seed={`${seed} ${kind}`} /> })}</div>
    </section>
  );
}
