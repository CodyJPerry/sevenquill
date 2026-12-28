import type { Author } from '../shared/changes';
import { pigmentOf } from './pigments';

/** The color of the original page and of a sheet several people share. */
export const VELLUM = '#d9cfb9';

export const isAgent = (author: Author) => author.role === 'agent' || author.role === 'recorded-agent';
export const isRecorded = (author: Author) => author.role === 'recorded-person' || author.role === 'recorded-agent';

/** A short label beside a name. Recordings and AI agents always have one. */
export function badgeOf(author: Author): string | null {
  if (isRecorded(author)) return isAgent(author) ? 'AI, recorded' : 'Recorded';
  return isAgent(author) ? 'AI' : null;
}

export function roleOf(author: Author, me: Author | null): string {
  if (author.id === me?.id) return 'You';
  if (isRecorded(author)) return isAgent(author) ? 'AI agent, recorded' : 'Recorded';
  return isAgent(author) ? 'AI agent' : 'On this page';
}

/** A name for use in a sentence. */
export function nameOf(authors: readonly Author[], id: string): string {
  const author = authors.find(candidate => candidate.id === id);
  if (!author) return 'Someone';
  return isRecorded(author) ? `${author.name} (recorded)` : author.name;
}

export const whose = (authors: readonly Author[], id: string, me: Author | null) => (id === me?.id ? 'your' : `${nameOf(authors, id)}’s`);
export const colorOf = (authors: readonly Author[], id: string) => {
  const author = authors.find(candidate => candidate.id === id);
  return author ? pigmentOf(author).color : VELLUM;
};
export const capitalized = (text: string) => text[0]!.toUpperCase() + text.slice(1);
export const count = (amount: number, thing: string) => `${amount} ${thing}${amount === 1 ? '' : 's'}`;
