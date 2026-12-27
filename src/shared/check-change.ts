import type { ChangeDraft } from './changes';
import { lineLength, LIMITS } from './limits';
import { fieldsOf, HEADER_ID, ORIGINAL, type SectionKind } from './page';

export type Checked<T> = { ok: true; value: T } | { ok: false; reason: string };

const ID = /^[A-Za-z0-9_-]{8,64}$/;
// Control characters, including line breaks: every field is a single line of plain text.
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f\u2028\u2029]+/g;

const refuse = (reason: string) => ({ ok: false, reason }) as const;
const isRecord = (raw: unknown): raw is Record<string, unknown> => typeof raw === 'object' && raw !== null && !Array.isArray(raw);

export const isId = (raw: unknown): raw is string => typeof raw === 'string' && ID.test(raw);

/** Every section that has ever existed on a page, on screen or not. */
export function originalKinds(): Map<string, SectionKind> {
  return new Map(ORIGINAL.map(section => [section.id, section.kind]));
}

function checkText(raw: unknown, maxLength: number, what: string): Checked<string> {
  if (typeof raw !== 'string') return refuse(`${what} must be text.`);
  const text = raw.replace(CONTROL_CHARACTERS, ' ').trim();
  if (!text) return refuse(`${what} can't be empty.`);
  if (text.length > maxLength) return refuse(`${what} can be at most ${maxLength} characters. This one has ${text.length}.`);
  return { ok: true, value: text };
}

export const checkName = (raw: unknown) => checkText(raw, LIMITS.nameLength, 'A name');

function checkAbove(raw: unknown, section: string, kinds: ReadonlyMap<string, SectionKind>): Checked<string[]> {
  const invalid = refuse('That spot on the page is not valid.');
  if (!Array.isArray(raw) || raw.at(-1) !== HEADER_ID) return invalid;
  if (new Set(raw).size !== raw.length) return invalid;
  if (!raw.every(id => typeof id === 'string' && id !== section && kinds.has(id))) return invalid;
  return { ok: true, value: [...raw] };
}

/**
 * Checks a change from a browser and copies only the fields it is allowed to set.
 * Anything extra, such as a claimed author, is dropped here.
 */
export function checkDraft(raw: unknown, kinds: ReadonlyMap<string, SectionKind>): Checked<ChangeDraft> {
  if (!isRecord(raw)) return refuse('That change could not be read.');
  const { type, section } = raw;

  if (type === 'add') {
    if (!isId(section) || kinds.has(section)) return refuse('That new section is not valid.');
    if (!isRecord(raw.text)) return refuse('A new note needs text.');
    const title = checkText(raw.text.title, lineLength('note', 'title'), 'A line');
    if (!title.ok) return title;
    const body = checkText(raw.text.body, lineLength('note', 'body'), 'A line');
    if (!body.ok) return body;
    const above = checkAbove(raw.above, section, kinds);
    if (!above.ok) return above;
    return { ok: true, value: { type, section, text: { title: title.value, body: body.value }, above: above.value } };
  }

  const kind = typeof section === 'string' ? kinds.get(section) : undefined;
  if (typeof section !== 'string' || !kind) return refuse('That section does not exist.');

  if (type === 'set') {
    const { field } = raw;
    if (typeof field !== 'string' || !fieldsOf(kind).includes(field)) return refuse('That line does not exist.');
    if (field === 'scene') {
      if (raw.value !== 'day' && raw.value !== 'night') return refuse('The scene can be day or night.');
      return { ok: true, value: { type, section, field, value: raw.value } };
    }
    const text = checkText(raw.value, lineLength(kind, field), 'A line');
    if (!text.ok) return text;
    return { ok: true, value: { type, section, field, value: text.value } };
  }

  if (type !== 'move' && type !== 'remove') return refuse('That kind of change is not known.');
  if (section === HEADER_ID) return refuse('The header always stays at the top.');
  if (type === 'remove') return { ok: true, value: { type, section } };

  const above = checkAbove(raw.above, section, kinds);
  if (!above.ok) return above;
  return { ok: true, value: { type, section, above: above.value } };
}
