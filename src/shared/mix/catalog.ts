import type { AgentDraft, BlockKind, Look } from './changes';

/** Everything an agent may choose from, and the longest each line may be. The server checks against this list. */
type Spec = {
  layouts: readonly string[];
  lines: Readonly<Record<string, number>>;
  /** Repeated lines are stored as item1Title, item1Body, item2Title and so on. */
  items?: { least: number; most: number; lines: Readonly<Record<string, number>> };
};

const POINT = { Title: 48, Body: 130 };

export const CATALOG: Readonly<Record<BlockKind, Spec>> = {
  header: { layouts: ['cover', 'window', 'masthead'], lines: { name: 28, title: 64, body: 150, action: 24 } },
  features: { layouts: ['rows', 'mosaic', 'pictures'], lines: { title: 60 }, items: { least: 2, most: 4, lines: POINT } },
  story: { layouts: ['letter', 'spread', 'statement'], lines: { title: 66, body: 360 } },
  steps: { layouts: ['numbers', 'stairs', 'thread'], lines: { title: 60 }, items: { least: 2, most: 4, lines: POINT } },
  prices: { layouts: ['menu', 'tickets', 'board'], lines: { title: 60 }, items: { least: 2, most: 4, lines: { Title: 36, Price: 12, Body: 90 } } },
  promise: { layouts: ['shout', 'framed', 'quiet'], lines: { body: 150 } },
  questions: { layouts: ['columns', 'ledger', 'chat'], lines: { title: 60 }, items: { least: 2, most: 4, lines: { Title: 70, Body: 190 } } },
  contact: { layouts: ['poster', 'postcard', 'strip'], lines: { title: 60, body: 140, action: 24 } },
  gallery: { layouts: ['wall', 'arches', 'proofs'], lines: { title: 60 }, items: { least: 3, most: 5, lines: { Title: 36 } } },
  schedule: { layouts: ['timetable', 'cards', 'timeline'], lines: { title: 60 }, items: { least: 2, most: 5, lines: { Time: 18, Title: 40, Body: 80 } } },
  people: { layouts: ['portraits', 'list', 'panels'], lines: { title: 60 }, items: { least: 2, most: 4, lines: { Title: 28, Body: 110 } } },
  photo: { layouts: ['full', 'caption', 'circle'], lines: { title: 60, body: 130 } },
};

export const LOOKS = {
  palette: ['ember', 'harbor', 'moss', 'citrus', 'night', 'plum', 'press', 'iris'],
  type: ['loud', 'editorial', 'classic', 'friendly', 'technical', 'poster'],
  shape: ['sharp', 'soft', 'round'],
  art: ['cutouts', 'discs', 'tiles', 'hills', 'garden', 'weave', 'contours', 'dots'],
} as const satisfies Record<keyof Look, readonly string[]>;

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f\u2028\u2029]+/g;
const isRecord = (raw: unknown): raw is Record<string, unknown> => typeof raw === 'object' && raw !== null && !Array.isArray(raw);
const isKind = (raw: unknown): raw is BlockKind => typeof raw === 'string' && Object.hasOwn(CATALOG, raw);

function lineOf(words: Record<string, unknown>, name: string, most: number): string | null {
  const raw = Object.hasOwn(words, name) ? words[name] : null;
  if (typeof raw !== 'string') return null;
  const text = raw.replace(CONTROL_CHARACTERS, ' ').trim();
  return text && text.length <= most ? text : null;
}

/**
 * Checks what an agent sent and copies only what the catalog allows, so nothing it writes can become code or styling.
 * Returns null for anything incomplete, too long or unknown.
 */
export function checkAgentDraft(raw: unknown): AgentDraft | null {
  if (!isRecord(raw)) return null;
  if (raw.type === 'look') {
    if (!isRecord(raw.look)) return null;
    const { palette, type, shape, art } = raw.look;
    const isAllowed = (part: keyof Look, value: unknown): value is string => (LOOKS[part] as readonly unknown[]).includes(value);
    if (!isAllowed('palette', palette) || !isAllowed('type', type) || !isAllowed('shape', shape) || !isAllowed('art', art)) return null;
    return { type: 'look', look: { palette, type, shape, art } };
  }
  if (raw.type !== 'block' || !isKind(raw.kind) || !isRecord(raw.words)) return null;
  const { layouts, lines, items } = CATALOG[raw.kind];
  if (typeof raw.layout !== 'string' || !layouts.includes(raw.layout)) return null;

  const words: Record<string, string> = {};
  for (const [name, most] of Object.entries(lines)) {
    const line = lineOf(raw.words, name, most);
    if (!line) return null;
    words[name] = line;
  }
  for (let i = 1; items && i <= items.most; i++) {
    const item = Object.entries(items.lines).map(([part, most]) => [`item${i}${part}`, lineOf(raw.words as Record<string, unknown>, `item${i}${part}`, most)] as const);
    if (item.some(([, line]) => !line)) {
      if (i <= items.least) return null;
      break;
    }
    for (const [name, line] of item) words[name] = line!;
  }
  return { type: 'block', kind: raw.kind, layout: raw.layout, words };
}
