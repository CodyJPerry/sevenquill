import { fieldKey, type Page } from '../shared/build-page';
import type { Author, UnsentChange } from '../shared/changes';
import { versionUnder, type Covers } from '../shared/covering';
import { nameOf } from './people';
import { ORIGINAL, type SectionKind } from '../shared/page';

const SECTION_NAMES: Record<SectionKind, string> = { header: 'Header', note: 'Note', stalls: 'Stalls', quote: 'Visitor quote', details: 'Getting there' };

const LINE_NAMES: Record<SectionKind, Record<string, string>> = {
  header: { title: 'title', body: 'text', button: 'button' },
  note: { title: 'heading', body: 'text' },
  stalls: {
    title: 'heading',
    stall1: 'first stall’s name',
    stall1About: 'first stall’s description',
    stall2: 'second stall’s name',
    stall2About: 'second stall’s description',
    stall3: 'third stall’s name',
    stall3About: 'third stall’s description',
  },
  quote: { text: 'words', by: 'visitor’s name' },
  details: { title: 'heading', when: 'hours', where: 'place', price: 'price' },
};

/** Notes are numbered from the top when there are several, so each has its own name. */
export function sectionName(page: Page, id: string): string {
  const { kind } = page.sections[id]!;
  const notes = page.order.filter(other => page.sections[other]!.kind === 'note');
  return kind === 'note' && notes.length > 1 ? `Note ${notes.indexOf(id) + 1}` : SECTION_NAMES[kind];
}

export const lineName = (page: Page, id: string, field: string) => `${sectionName(page, id)}, ${LINE_NAMES[page.sections[id]!.kind][field]}`;

export type Credit = {
  /** Who wrote the words now showing. */
  words: string;
  /** How many versions are underneath, or null when there are none. */
  under: string | null;
  /** The newest change underneath. Null when only the original is. */
  newestUnder: string | null;
};

export function lineCredit(page: Page, id: string, field: string, { changes, authors, me }: { changes: readonly UnsentChange[]; authors: readonly Author[]; me: Author | null }): Credit {
  const writer = page.writtenBy[fieldKey(id, field)];
  if (writer === undefined) return { words: 'From the original page', under: null, newestUnder: null };
  const switchedOnVersions = changes.filter(change => {
    const writesLine = (change.type === 'set' && change.field === field) || change.type === 'add';
    return writesLine && change.section === id && page.statuses.has(change.ref);
  }).length;
  const isOriginal = ORIGINAL.some(section => section.id === id);
  const underneath = switchedOnVersions - 1 + (isOriginal ? 1 : 0);
  return {
    words: `${writer === me?.id ? 'Your' : `${nameOf(authors, writer)}’s`} words`,
    under: underneath ? `over ${underneath} earlier version${underneath > 1 ? 's' : ''}` : null,
    newestUnder: versionUnder(changes, page, id, field)?.ref ?? null,
  };
}

export const creditText = ({ words, under }: Credit) => (under ? `${words}, ${under}` : words);

/** What to tell me when finished work hid other work. Null when nothing did. */
export function describeCovers({ mine, theirs }: Covers, authors: readonly Author[]): string | null {
  const [first] = mine;
  if (first && mine.length > 1) return `${mine.length} of your changes were covered by others. They’re kept underneath, on your sheet.`;
  if (first?.field) return `${nameOf(authors, first.over)} changed a line you wrote. Yours is kept underneath, on your sheet.`;
  if (first) return `${nameOf(authors, first.over)} removed a section you worked on. Your work is kept underneath, on your sheet.`;
  const [other] = theirs;
  if (!other) return null;
  if (theirs.length > 1) return 'Your words show now. Others’ are kept underneath, on their sheets.';
  return youWroteOver(nameOf(authors, other.under.author));
}

export const youWroteOver = (name: string) => `Your words show now. ${name}’s are kept underneath, on ${name}’s sheet.`;
