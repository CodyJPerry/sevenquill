import { Items, itemsOf, type Layouts, Title } from './parts';
import { Portrait } from './portrait';

export const story: Layouts = {
  /** Read like a letter: one narrow column with a large first letter. */
  letter: ({ words }) => <div className="letter-page"><Title>{words.title!}</Title><p className="long">{words.body}</p></div>,
  /** Art and words share a dark spread. */
  spread: ({ words, art }) => <>{art()}<div className="side"><Title>{words.title!}</Title><p className="long">{words.body}</p></div></>,
  /** The words themselves are the picture. */
  statement: ({ words }) => <><Title>{words.title!}</Title><p className="long">{words.body}</p></>,
};

export const people: Layouts = {
  /** Tall portraits in a row. */
  portraits: ({ words }) => <><Title>{words.title!}</Title><Items words={words}>{({ title, body }) => <><Portrait seed={title} /><h3>{title}</h3><p>{body}</p></>}</Items></>,
  /** Small round portraits, like a staff noticeboard. */
  list: ({ words }) => <><Title>{words.title!}</Title><Items words={words}>{({ title, body }) => <><Portrait seed={title} /><div><h3>{title}</h3><p>{body}</p></div></>}</Items></>,
  /** Portraits edge to edge on the darkest color. */
  panels: ({ words }) => <><Title>{words.title!}</Title><Items words={words}>{({ title, body }) => <><Portrait seed={title} /><div><h3>{title}</h3><p>{body}</p></div></>}</Items></>,
};

export const gallery: Layouts = {
  /** Frames of different sizes, hung close together. */
  wall: ({ words, art }) => <><Title>{words.title!}</Title><Items words={words}>{({ title }, i) => <>{art(`${title} ${i}`)}<p>{title}</p></>}</Items></>,
  /** A row of arched windows. */
  arches: ({ words, art }) => <><Title>{words.title!}</Title><Items words={words}>{({ title }, i) => <>{art(`${title} ${i}`)}<p>{title}</p></>}</Items></>,
  /** Two large pictures, then the rest, on a dark page. */
  proofs: ({ words, art }) => <><Title>{words.title!}</Title><Items words={words}>{({ title }, i) => <>{art(`${title} ${i}`)}<p>{title}</p></>}</Items></>,
};

export const questions: Layouts = {
  /** Questions large enough to scan, two across. */
  columns: ({ words }) => <><Title>{words.title!}</Title><Items words={words}>{({ title, body }) => <><h3 className="said">{title}</h3><p>{body}</p></>}</Items></>,
  /** Ruled lines, question on the left and answer on the right. */
  ledger: ({ words }) => <><Title>{words.title!}</Title><Items words={words}>{({ title, body }) => <><h3>{title}</h3><p>{body}</p></>}</Items></>,
  /** Asked and answered like messages. */
  chat: ({ words }) => <><Title>{words.title!}</Title><ul>{itemsOf(words).map(({ title, body }) => <li key={title}><h3>{title}</h3><p>{body}</p></li>)}</ul></>,
};
