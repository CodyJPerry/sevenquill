import type { CSSProperties } from 'react';
import { Items, itemsOf, type Layouts, Title } from './parts';

export const features: Layouts = {
  /** Large names in ruled rows. */
  rows: ({ words }) => <><Title>{words.title!}</Title><Items words={words}>{({ title, body }) => <><h3 className="said">{title}</h3><p>{body}</p></>}</Items></>,
  /** Panels of color in different sizes, fitted together. */
  mosaic: ({ words }) => <><Title>{words.title!}</Title><Items words={words}>{({ title, body }) => <><h3 className="said">{title}</h3><p>{body}</p></>}</Items></>,
  /** Each with its own picture. */
  pictures: ({ words, art }) => <><Title>{words.title!}</Title><Items words={words}>{({ title, body }, i) => <>{art(`${title} ${i}`)}<h3>{title}</h3><p>{body}</p></>}</Items></>,
};

export const steps: Layouts = {
  /** Enormous numbers down the page. */
  numbers: ({ words }) => <><Title>{words.title!}</Title><Items words={words}>{({ title, body }, i) => <><b className="number">{i + 1}</b><h3>{title}</h3><p>{body}</p></>}</Items></>,
  /** Each step sits lower than the last. */
  stairs: ({ words }) => <><Title>{words.title!}</Title><Items words={words}>{({ title, body }, i) => <><b className="number">{i + 1}</b><h3>{title}</h3><p>{body}</p></>}</Items></>,
  /** Beads on one thread. */
  thread: ({ words }) => <><Title>{words.title!}</Title><Items words={words}>{({ title, body }, i) => <><b className="number">{i + 1}</b><div><h3>{title}</h3><p>{body}</p></div></>}</Items></>,
};

/** One size for every price in a row, set by the longest price and how many columns share the width. */
const fitPrices = (items: { price: string }[]) => Math.min(1, 4 / Math.max(...items.map(({ price }) => price.length))) * (items.length > 3 ? 0.74 : 1);
export const prices: Layouts = {
  /** A cafe menu: name, dotted line, price. */
  menu: ({ words }) => <><Title>{words.title!}</Title><Items words={words}>{({ title, price, body }) => <><div className="row"><h3>{title}</h3><i /><b className="price">{price}</b></div><p>{body}</p></>}</Items></>,
  /** Torn-off tickets, each a different color. */
  tickets: ({ words }) => <><Title>{words.title!}</Title><Items words={words}>{({ title, price, body }) => <><b className="price">{price}</b><div><h3>{title}</h3><p>{body}</p></div></>}</Items></>,
  /** Prices as the largest thing on the page. */
  board: ({ words }) => <><Title>{words.title!}</Title><Items words={words} style={{ '--price-fit': fitPrices(itemsOf(words)) } as CSSProperties}>{({ title, price, body }) => <><b className="price">{price}</b><h3>{title}</h3><p>{body}</p></>}</Items></>,
};

export const schedule: Layouts = {
  /** A departures board. */
  timetable: ({ words }) => <><Title>{words.title!}</Title><Items words={words}>{({ time, title, body }) => <><b className="time">{time}</b><h3>{title}</h3><p>{body}</p></>}</Items></>,
  /** Bright calendar cards. */
  cards: ({ words }) => <><Title>{words.title!}</Title><Items words={words}>{({ time, title, body }) => <><b className="time">{time}</b><h3>{title}</h3><p>{body}</p></>}</Items></>,
  /** Moments along one line. */
  timeline: ({ words }) => <><Title>{words.title!}</Title><Items words={words}>{({ time, title, body }) => <><b className="time">{time}</b><h3>{title}</h3><p>{body}</p></>}</Items></>,
};
