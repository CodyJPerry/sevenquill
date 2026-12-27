import { fieldKey, type Page } from '../shared/build-page';
import type { Author, UnsentChange } from '../shared/changes';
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

/** Who wrote the words now showing on a line, and how many versions are underneath. */
export function lineCredit(page: Page, id: string, field: string, { changes, authors, me }: { changes: readonly UnsentChange[]; authors: readonly Author[]; me: Author | null }): string {
  const writer = page.writtenBy[fieldKey(id, field)];
  if (writer === undefined) return 'From the original page';
  const switchedOnVersions = changes.filter(change => {
    const writesLine = (change.type === 'set' && change.field === field) || change.type === 'add';
    return writesLine && change.section === id && page.statuses.has(change.ref);
  }).length;
  const isOriginal = ORIGINAL.some(section => section.id === id);
  const underneath = switchedOnVersions - 1 + (isOriginal ? 1 : 0);
  const whose = writer === me?.id ? 'Your' : `${authors.find(author => author.id === writer)?.name ?? 'Someone'}’s`;
  return `${whose} words${underneath ? `, over ${underneath} earlier version${underneath > 1 ? 's' : ''}` : ''}`;
}
