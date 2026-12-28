const SHARED_MAIL = new Set(['gmail', 'googlemail', 'outlook', 'hotmail', 'icloud', 'yahoo', 'proton', 'protonmail', 'live', 'fastmail']);
const wordsIn = (text: string, least: number) => (text.toLowerCase().match(/\p{L}+/gu) ?? []).filter(word => word.length >= least);

/**
 * Claude Code tells every session the email address of whoever is signed in, and a designer once turned part of one into a business name.
 * This finds any word that repeats the start of a name in the address, unless the request used that word itself.
 */
export function mentionsOwner(value: unknown, email: string, asked: string): boolean {
  const [local = '', domain = ''] = email.split('@');
  const company = domain.split('.')[0]!;
  const parts = wordsIn(SHARED_MAIL.has(company) ? local : `${local} ${company}`, 4);
  const known = new Set(wordsIn(asked, 1));
  const repeats = (word: string) => parts.some(part => part.startsWith(word) || word.startsWith(part));
  // "The Quimbys" gives away as much as "Quimby".
  return wordsIn(JSON.stringify(value), 4).some(word => !known.has(word) && (repeats(word) || (word.length > 4 && word.endsWith('s') && repeats(word.slice(0, -1)))));
}
