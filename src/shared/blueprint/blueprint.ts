import { LIMITS } from '../limits';

/** One thing a part is given to show. */
export type Field =
  | { type: 'text' | 'number' | 'flag'; about?: string }
  | { type: 'list'; about?: string; item: Fields };
export type Fields = Record<string, Field>;
export type PartSize = 'narrow' | 'wide' | 'bar' | 'full';
export type Part = { id: string; title: string; job: string; size: PartSize; shows: Fields; does: { action: string; with: string }[] };
/** What every designer agrees on: the parts, and what each one shows and does. Never how it looks. */
export type Blueprint = { name: string; kind: 'screen' | 'site'; about: string; parts: Part[] };

export type Checked<T> = { ok: true; value: T } | { ok: false; reasons: string[] };

const PART_ID = /^[a-z][a-z0-9]{0,23}$/;
const NAME = /^[a-zA-Z][a-zA-Z0-9]{0,31}$/;
/** Names every JavaScript object already has. */
const TAKEN = new Set(['constructor', 'prototype', 'toString', 'valueOf']);
const MAX_LIST_DEPTH = 3;

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose => typeof value === 'object' && value !== null && !Array.isArray(value);
const isWords = (value: unknown, max: number): value is string => typeof value === 'string' && value.trim() !== '' && value.length <= max;
export const isName = (value: unknown): value is string => typeof value === 'string' && NAME.test(value) && !TAKEN.has(value);

function readFields(raw: unknown, where: string, reasons: string[], depth = 0): Fields {
  if (!isObject(raw)) { reasons.push(`${where} needs a list of fields`); return {}; }
  const entries = Object.entries(raw);
  if (entries.length > LIMITS.app.fieldsPerPart) reasons.push(`${where} has more than ${LIMITS.app.fieldsPerPart} fields`);
  return Object.fromEntries(entries.flatMap(([name, field]): [string, Field][] => {
    const here = `${where}.${name}`;
    if (!isName(name)) { reasons.push(`${here} isn’t a usable field name`); return []; }
    if (!isObject(field)) { reasons.push(`${here} needs a type`); return []; }
    const about = isWords(field.about, 200) ? { about: field.about } : {};
    if (field.type === 'text' || field.type === 'number' || field.type === 'flag') return [[name, { type: field.type, ...about }]];
    if (field.type === 'list' && depth < MAX_LIST_DEPTH) return [[name, { type: 'list', ...about, item: readFields(field.item, here, reasons, depth + 1) }]];
    reasons.push(field.type === 'list' ? `${here} has lists nested too deeply` : `${here} has an unknown type`);
    return [];
  }));
}

/** Reads a blueprint from someone we don't trust. Anything it doesn't name is left out. */
export function readBlueprint(raw: unknown): Checked<Blueprint> {
  const reasons: string[] = [];
  if (!isObject(raw)) return { ok: false, reasons: ['The blueprint isn’t an object'] };
  const { name, kind, about } = raw;
  if (!isWords(name, 40)) reasons.push('The app needs a short name');
  if (kind !== 'screen' && kind !== 'site') reasons.push('The kind must be screen or site');
  if (!isWords(about, 300)) reasons.push('The app needs one sentence about it');
  const list = Array.isArray(raw.parts) ? raw.parts : [];
  if (list.length < 1 || list.length > LIMITS.app.parts) reasons.push(`There must be 1 to ${LIMITS.app.parts} parts`);

  const seen = new Set<string>();
  const parts = list.slice(0, LIMITS.app.parts).flatMap((part: unknown, i): Part[] => {
    const where = `Part ${i + 1}`;
    if (!isObject(part)) { reasons.push(`${where} isn’t an object`); return []; }
    const { id, title, job, size } = part;
    if (typeof id !== 'string' || !PART_ID.test(id) || TAKEN.has(id)) { reasons.push(`${where} needs a short lowercase id`); return []; }
    if (seen.has(id)) reasons.push(`Two parts are called ${id}`);
    seen.add(id);
    if (!isWords(title, 40)) reasons.push(`${id} needs a title`);
    if (!isWords(job, 300)) reasons.push(`${id} needs a job`);
    const sizes: unknown[] = kind === 'site' ? ['full'] : ['narrow', 'wide', 'bar'];
    if (!sizes.includes(size)) reasons.push(`${id} must be ${sizes.join(', ')}`);
    const does = (Array.isArray(part.does) ? part.does : []).flatMap((step: unknown) => {
      if (isObject(step) && isName(step.action)) return [{ action: step.action, with: isWords(step.with, 300) ? step.with : 'nothing' }];
      reasons.push(`${id} has an action without a usable name`);
      return [];
    });
    if (does.length > LIMITS.app.actionsPerPart) reasons.push(`${id} has more than ${LIMITS.app.actionsPerPart} actions`);
    if (new Set(does.map(({ action }) => action)).size !== does.length) reasons.push(`${id} lists an action twice`);
    return [{ id, title: title as string, job: job as string, size: size as PartSize, shows: readFields(part.shows, id, reasons), does }];
  });
  if (kind === 'screen' && parts.filter(({ size }) => size === 'bar').length !== 1) reasons.push('A screen needs exactly one bar');
  const blueprint = { name, kind, about, parts } as Blueprint;
  if (!reasons.length && JSON.stringify(blueprint).length > LIMITS.app.blueprintLength) reasons.push('The blueprint is too long');
  return reasons.length ? { ok: false, reasons } : { ok: true, value: blueprint };
}

/** The server never runs a program, so size is all it can check. The sealed frame does the rest. */
export const programProblem = (program: unknown): string | null =>
  typeof program !== 'string' || !program.trim() ? 'The program is empty' : program.length > LIMITS.app.programLength ? 'The program is too long' : null;

export type Shown = Record<string, string | number | boolean | ShownItem[]>;
type ShownItem = Shown;

const EMPTY = { text: '', number: 0, flag: false } as const;

/** Makes what a program handed back match the blueprint exactly. Missing or wrong values become empty ones, and are reported. */
export function readShown(fields: Fields, raw: unknown, where: string, report: (problem: string) => void): Shown {
  const given = isObject(raw) ? raw : {};
  return Object.fromEntries(Object.entries(fields).map(([name, field]) => {
    const value = Object.hasOwn(given, name) ? given[name] : undefined;
    const here = `${where}.${name}`;
    if (field.type === 'list') {
      if (!Array.isArray(value)) { report(`${here} isn’t a list`); return [name, []]; }
      if (value.length > LIMITS.app.listLength) report(`${here} is too long to show in full`);
      return [name, value.slice(0, LIMITS.app.listLength).map(item => readShown(field.item, item, here, report))];
    }
    if (field.type === 'text' && (typeof value === 'string' || typeof value === 'number')) return [name, String(value).slice(0, LIMITS.app.textLength)];
    if (field.type === 'number' && typeof value === 'number' && Number.isFinite(value)) return [name, value];
    if (field.type === 'flag' && typeof value === 'boolean') return [name, value];
    report(`${here} isn’t a ${field.type}`);
    return [name, EMPTY[field.type]];
  }));
}
