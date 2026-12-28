import type { SectionKind } from './page';

/** Every limit in one place. The server enforces them; the browser uses them to explain. */
export const LIMITS = {
  connectionsPerPage: 8,
  authorsPerPage: 12,
  /** AI designers have their own places, so a big team never keeps people out. */
  designersPerPage: 24,
  changesPerPage: 1000,
  /** On a designer page, the most of those that people's picks may use. The rest is kept for the designers. */
  picksPerPage: 600,
  nameLength: 24,
  changesPerMinute: 60,
  /** What a browser sends. */
  cursorsPerSecond: 10,
  /** What the server passes on. Slightly higher, because network delays can bunch messages together. */
  cursorsPerSecondAccepted: 15,
  /** After this long without typing, someone with a line open no longer counts as writing. */
  writingIdleMs: 60_000,
  /** A page and its public page are deleted after this long without a change. */
  pageLifetimeMs: 30 * 24 * 60 * 60 * 1000,
  /** The shortest time between two publishes of one page. */
  publishGapMs: 2_000,
  /** The shortest time between two recorded changes. */
  recordingGapMs: 1_000,
  messageLength: 64_000,
  /** What one designed app may hold. */
  app: {
    nameLength: 40,
    parts: 8,
    actionsPerPart: 12,
    fieldsPerPart: 40,
    blueprintLength: 24_000,
    programLength: 24_000,
    partLength: 12_000,
    shellLength: 4_000,
    /** How deep one part's elements may nest. */
    depth: 24,
    /** What the program may hand back, as text. */
    stateLength: 200_000,
    /** What someone has written of one thing so far. It has to fit a whole plan, so everyone can watch it take shape. */
    doingLength: 60_000,
    listLength: 100,
    textLength: 4_000,
    /** Elements drawn in one part, so nested lists can't grow without end. */
    drawnPerPart: 3_000,
    /** How long the program gets to start, and then to answer each action, before it's stopped. */
    startMs: 5_000,
    answerMs: 1_500,
  },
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
