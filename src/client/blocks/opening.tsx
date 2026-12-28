import type { CSSProperties } from 'react';
import { Button, fit, type Layouts, Title } from './parts';

export const header: Layouts = {
  /** Art edge to edge, with the words on a sheet laid over it. */
  cover: ({ words, art }) => <>{art()}<div className="card"><p className="name">{words.name}</p><Title as="h1">{words.title!}</Title><p className="lead">{words.body}</p><Button>{words.action!}</Button></div></>,
  /** A tall window of art beside a tall column of words. */
  window: ({ words, art }) => <><div className="side"><p className="name">{words.name}</p><Title as="h1">{words.title!}</Title><div className="foot"><p className="lead">{words.body}</p><Button>{words.action!}</Button></div></div>{art()}</>,
  /** The title runs the full width like a front page, above a wide strip of art. */
  masthead: ({ words, art }) => <><div className="top"><p className="name">{words.name}</p><Button>{words.action!}</Button></div><Title as="h1">{words.title!}</Title>{art()}<p className="lead">{words.body}</p></>,
};

export const photo: Layouts = {
  /** One picture as tall as a screen, with a label in the corner. */
  full: ({ words, art }) => <>{art()}<div className="card"><Title>{words.title!}</Title><p>{words.body}</p></div></>,
  /** A wide picture captioned like a magazine plate. */
  caption: ({ words, art }) => <>{art()}<div className="beneath"><Title>{words.title!}</Title><p className="lead">{words.body}</p></div></>,
  /** A round picture rolling off the edge of a dark page. */
  circle: ({ words, art }) => <><div className="side"><Title>{words.title!}</Title><p className="lead">{words.body}</p></div>{art()}</>,
};

const sizeOf = (text: string) => ({ '--fit': Math.max(0.6, fit(text) + (text.length > 90 ? 0.06 : 0.16)) }) as CSSProperties;
export const promise: Layouts = {
  /** Set as large as it will go. */
  shout: ({ words }) => <p className="said" style={sizeOf(words.body!)}>{words.body}</p>,
  /** A sheet of paper in a frame of art. */
  framed: ({ words, art }) => <>{art()}<p className="said" style={sizeOf(words.body!)}>{words.body}</p></>,
  /** Plain words beside a small medallion. */
  quiet: ({ words, art }) => <>{art()}<p className="said" style={sizeOf(words.body!)}>{words.body}</p></>,
};

export const contact: Layouts = {
  /** A closing poster with one thing to do. */
  poster: ({ words }) => <><Title>{words.title!}</Title><div className="foot"><p className="lead">{words.body}</p><Button>{words.action!}</Button></div></>,
  /** A postcard, stamp and all, lying on the art. */
  postcard: ({ words, art }) => <>{art()}<div className="card"><div><Title>{words.title!}</Title></div><div className="bubble"><div className="stamp">{art('stamp')}</div><p>{words.body}</p><Button>{words.action!}</Button></div></div></>,
  /** A bright strip that gets to the point. */
  strip: ({ words }) => <><div><Title>{words.title!}</Title><p className="lead">{words.body}</p></div><Button>{words.action!}</Button></>,
};
