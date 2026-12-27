import type { SectionKind } from './page';

/** Every limit in one place. The server enforces them; the browser uses them to explain. */
export const LIMITS = {
  connectionsPerPage: 8,
  authorsPerPage: 12,
  changesPerPage: 1000,
  nameLength: 24,
  changesPerMinute: 60,
  /** What a browser sends. */
  cursorsPerSecond: 10,
  /** What the server passes on. Slightly higher, because network delays can bunch messages together. */
  cursorsPerSecondAccepted: 15,
  messageLength: 64_000,
} as const;

const STALL = { name: 18, about: 64 };
/** Longest text each line takes. The design's sections have fixed heights, so a line can't outgrow its section. */
const LINE_LENGTHS: Record<SectionKind, Record<string, number>> = {
  header: { title: 40, body: 64, button: 26 },
  note: { title: 40, body: 64 },
  stalls: { title: 40, stall1: STALL.name, stall1About: STALL.about, stall2: STALL.name, stall2About: STALL.about, stall3: STALL.name, stall3About: STALL.about },
  quote: { text: 90, by: 64 },
  details: { title: 40, when: 34, where: 34, price: 34 },
};

export const lineLength = (kind: SectionKind, field: string): number => LINE_LENGTHS[kind][field]!;
