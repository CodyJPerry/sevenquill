import type { CSSProperties, ReactNode } from 'react';

export type Words = Readonly<Record<string, string>>;
/** `art` draws one picture. Give each picture in a block its own name so they differ. */
export type Parts = { words: Words; art: (name?: string) => ReactNode };
export type Layouts = Record<string, (parts: Parts) => ReactNode>;

/** Short titles are set huge and long ones smaller, so every title fills its space on purpose. */
export const fit = (text: string) => (text.length <= 16 ? 1 : text.length <= 30 ? 0.82 : text.length <= 48 ? 0.66 : 0.54);
export const Title = ({ children, as: Tag = 'h2' }: { children: string; as?: 'h1' | 'h2' }) => <Tag className="title" style={{ '--fit': fit(children) } as CSSProperties}>{children}</Tag>;
export const Button = ({ children }: { children: string }) => <span className="action">{children}</span>;

export type Item = { title: string; body: string; price: string; time: string };
/** Repeated words are numbered lines: item1Title, item1Price, item1Body, item2Title and so on. */
export function itemsOf(words: Words): Item[] {
  const items = [];
  for (let i = 1; words[`item${i}Title`]; i++) items.push({ title: words[`item${i}Title`]!, body: words[`item${i}Body`] ?? '', price: words[`item${i}Price`] ?? '', time: words[`item${i}Time`] ?? '' });
  return items;
}

/** A list with one entry per item. Its class says how many there are, so a layout can place them. */
export function Items({ words, children, style }: { words: Words; children: (item: Item, index: number) => ReactNode; style?: CSSProperties }) {
  const items = itemsOf(words);
  return <ul className={`of-${items.length}`} style={style}>{items.map((item, i) => <li key={i}>{children(item, i)}</li>)}</ul>;
}
