/** What a browser may ask for. It never includes an author, a time or a position in the order. */
export type ChangeDraft =
  | { type: 'set'; section: string; field: string; value: string }
  | { type: 'add'; section: string; text: { title: string; body: string }; above: string[] }
  | { type: 'move'; section: string; above: string[] }
  | { type: 'remove'; section: string };

/** A change that hasn't been confirmed yet, shown on its author's own screen. */
export type UnsentChange = ChangeDraft & { ref: string; author: string };

/** A stored change. The server sets `seq`, `author` and `at`. Never altered or deleted. */
export type Change = UnsentChange & { seq: number; at: number };

/** `pigment` is the person's place in the joining order, from 0. It decides their color and feather marking. */
export type Author = { id: string; name: string; pigment: number; role: Role };

/** Recorded collaborators play from a script on the server. Nobody can join as one. */
export type Role = 'person' | 'agent' | 'recorded-person' | 'recorded-agent';
