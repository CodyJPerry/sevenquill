import { LIMITS } from '../limits';
import type { AppChange } from './app-mix';
import { type Blueprint, type Checked, programProblem, readBlueprint } from './blueprint';
import { type Look, readLook, readPart, readShell } from './design';

/** What every designer on a page works from: the contract, and the program that makes it work. */
export type AppPlan = { blueprint: Blueprint; program: string };

/** What a designer may do: add to their own design. A later one of the same thing is a newer version of it. */
export type AppDraft =
  | { type: 'look'; look: Look }
  | { type: 'shell'; css: string }
  | { type: 'part'; part: string; html: string };

/** One designer's newest work. Anything not made yet is missing. */
export type AppSheet = { look: Look | null; shell: string; parts: Record<string, string> };

export type Step = 'planning' | 'drawing' | 'checking' | 'fixing';
/** What someone is doing this second. `designer` is null for the planner. `text` is all they've written of it so far. */
export type Doing = { designer: string | null; step: Step; part: string | null; text: string };

const STEPS: readonly unknown[] = ['planning', 'drawing', 'checking', 'fixing'] satisfies Step[];
const asObject = (raw: unknown) => (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
const refuse = (...reasons: string[]) => ({ ok: false as const, reasons });

export function readPlan(raw: unknown): Checked<AppPlan> {
  const { blueprint, program } = asObject(raw);
  const read = readBlueprint(blueprint), problem = programProblem(program);
  if (!read.ok || problem) return refuse(...(read.ok ? [] : read.reasons), ...(problem ? [problem] : []));
  return { ok: true, value: { blueprint: read.value, program: program as string } };
}

/** Reads one piece of a design from someone we don't trust, and checks it against the page's own blueprint. */
export function readAppDraft(blueprint: Blueprint, raw: unknown): Checked<AppDraft> {
  const { type, look, css, part, html } = asObject(raw);
  if (type === 'look') {
    const read = readLook(look);
    return read.ok ? { ok: true, value: { type, look: read.value } } : read;
  }
  if (type === 'shell' && typeof css === 'string') {
    const read = readShell(blueprint, css);
    return read.ok ? { ok: true, value: { type, css } } : read;
  }
  if (type === 'part' && typeof part === 'string' && typeof html === 'string') {
    if (html.length > LIMITS.app.partLength) return refuse(`${part.slice(0, 40)} has too many characters`);
    const read = readPart(blueprint, part, html);
    return read.ok ? { ok: true, value: { type, part, html } } : read;
  }
  return refuse('That isn’t a look, an arrangement or a part');
}

/** Every designer's newest work, by designer. What people picked isn't part of anyone's design. */
export function appSheets(changes: readonly AppChange[]): Record<string, AppSheet> {
  const sheets: Record<string, AppSheet> = {};
  for (const change of changes) {
    if (change.type !== 'look' && change.type !== 'shell' && change.type !== 'part') continue;
    const sheet = (sheets[change.author] ??= { look: null, shell: '', parts: {} });
    if (change.type === 'look') sheet.look = change.look;
    else if (change.type === 'shell') sheet.shell = change.css;
    else sheet.parts[change.part] = change.html;
  }
  return sheets;
}

export function readDoing(raw: unknown): Doing | null {
  const { designer, step, part, text } = asObject(raw);
  if (!STEPS.includes(step) || typeof text !== 'string' || (designer !== null && typeof designer !== 'string') || (part !== null && typeof part !== 'string')) return null;
  return { designer, step: step as Step, part: part && part.slice(0, 24), text: text.slice(-LIMITS.app.doingLength) };
}
