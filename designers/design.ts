import type { Checked } from '../src/shared/blueprint/blueprint';
import { type AppDraft, type AppPlan, type AppSheet, readAppDraft } from '../src/shared/blueprint/changes';
import { FONTS } from '../src/shared/blueprint/design';
import { LIMITS } from '../src/shared/limits';
import type { Profile } from '../src/shared/mix/designers';
import type { Ask } from './claude';
import { mentionsOwner } from './owner';
import type { Sample } from './plan';
import { sections } from './sections';
import { PRIVATE } from './team';

/** From the project's frontend design guide, keeping only what applies inside a sealed part with no pictures. */
const TASTE = `Taste:
- Commit to one direction and carry it everywhere: one accent, one corner size, one light or dark theme. Mixing styles looks careless.
- Avoid what every AI makes: purple or blue glows, glass panels, gradient text, rows of identical white rounded cards, cream paper with brass or terracotta, and serif headings used only to look creative. Use one of these only if your view truly asks for it.
- No pure #000000 or #ffffff. Use near-blacks and near-whites tinted toward your palette.
- Build hierarchy from size, weight, space and color together, not by making everything bold. Tighten letter-spacing slightly on type over 40px. Numbers that line up or change use tabular figures.
- Separate things with space before lines, and lines before boxes. No box inside a box inside a box.
- Shadows only to show that something is lifted or can be pressed.
- Design every state: empty, chosen, done, unavailable, hover, focus and pressed.
- Leave out decoration that pretends to mean something: numbered labels like 01 / 04, tiny capitals above every heading, colored dots with no meaning, version numbers, em dashes.`;

const DESIGNING = `You are a product designer with a strong point of view. You style software that already works. Several designers style the same blueprint, and people will mix parts from different designers, so follow the contract exactly and be bold inside it.

Reply with sections only: first "=== look", then "=== shell", then one "=== part:ID" for every part in the blueprint. No other words, no code fences, no comments.

=== look
One JSON object with exactly these keys. Colors are hex:
{"paper":app background,"panel":surface on paper,"ink":main text,"muted":quiet text,"line":borders,"main":strongest color,"onMain":text on main,"second":another color,"onSecond":text on second,"display":heading font,"text":reading font,"radius":like "0px" or "18px"}
Fonts must come from: ${FONTS.join(', ')}. ink and muted must be easy to read on both paper and panel (4.5 to 1), onMain on main, onSecond on second.

=== shell
Plain CSS, with no <style> tag, that places the parts on a page 1280px wide. Style only ".shell" (a grid: columns, areas, gap, padding, background) and ".shell > [data-part=ID]" (grid-area). Every part must be placed. Never set rows or heights: each row is as tall as what's in it, and the page scrolls. "bar" parts are short and wide, "narrow" parts 240 to 340px wide, "wide" parts 560 to 900px. Put parts of similar height beside each other, and let a tall one span rows, so no large gaps are left. Make the arrangement your own. A site's "full" parts are one column with no padding around them. Phones are stacked for you.

=== part:ID
HTML, then one <style>. Each part is sealed off, so its class names can't clash.
Blanks and behavior, and there is no other way to add either:
- {{field}} prints a field. It works in text and in attributes, such as style="--n:{{item.percent}}".
- <li data-each="item in items"> repeats an element for each item in a list. Inside, use {{item.name}}.
- data-if="field" or data-if="!item.done" shows an element only when that's true. Only a field, with an optional "!": no comparisons.
- data-class="done: item.done; late: item.late" adds fixed class names when true.
- <button data-do="action" data-with="{{item.id}}"> runs an action. <form data-do="action"> sends its inputs by name.
- <button data-go="ID"> scrolls to another part. Use it for a website's menu, and only with real part IDs.
Contract:
- Use every field and every action the blueprint lists for that part, and only those.
- Colors, fonts and corners only through var(--paper) var(--panel) var(--ink) var(--muted) var(--line) var(--main) var(--on-main) var(--second) var(--on-second) var(--display) var(--text) var(--radius), and color-mix() of them. Never write a color or a font name in a part: another designer's colors may be used with it. Text on main or on second uses its "on" color. All other text uses ink or muted: main and second are for shapes and backgrounds, never for text, because a teammate's may be too pale to read.
- Nothing may ever be cut off. The part grows as tall as its content: start with one root element with min-height 100%, box-sizing border-box and at least 16px of padding inside its edges. Never set a fixed height, max-height or overflow on anything holding text or controls, and never put text over other text. Let lines wrap between words: use minmax(0, 1fr) and flex-wrap. Never split a word: size big type with clamp() and cqi units so the longest word fits even in a wide font. Use overflow-wrap: anywhere only on addresses, code and things people type.
- It must look right at every width it could be given, using @container (min-width: …): narrow 240 to 358px, wide 358 to 900px, bar 358 to 1256px, full 390 to 1280px. The smallest is a phone. Lines get longer when the app is used, so leave room.
- Everything that can be pressed must look like it can be.
- Real buttons, inputs with aria-label or a label, targets at least 40px tall, visible :focus-visible. Text at least 13px.
- Plain elements, inline SVG and CSS drawings only. No scripts, links, pictures, outside files, url(), position fixed or sticky, emoji or invented facts. Any words you add are short labels.
- Motion: small CSS transitions only, inside @media (prefers-reduced-motion: no-preference).
- Each part must stay under ${Math.floor(LIMITS.app.partLength * 0.8)} characters.
Design it as if it will be judged against the best product design this year. Decide on one memorable idea and carry it through every part: how information is drawn matters more than decoration.
${TASTE}
${PRIVATE}`;

export type Brief = { ask: Ask; designer: Profile; request: string; email: string; plan: AppPlan; sample: Sample; signal?: AbortSignal };
type Working = {
  /** Gets each piece as soon as it's finished and passes the rules. */
  onDraft: (draft: AppDraft) => void;
  /** Gets the end of a part while it's being written. */
  onWriting: (part: string, text: string) => void;
  /** Hears why a piece broke the rules. It gets one more try. */
  onRefused?: (name: string, reasons: string[]) => void;
};

const briefFor = ({ designer: { name, style, view }, request, plan, sample }: Brief) =>
  `<request>${request}</request>\nYou are ${name}, ${style}. ${view}\n\nBlueprint:\n${JSON.stringify(plan.blueprint, null, 1)}\n\n${sample ? `What each part is given when it opens:\n${sample}` : 'Nobody could try the program yet, so make sure every field has room to grow.'}`;

const PART = 'part:';
/** Turns one section into something the page could store, if it follows the rules. */
function readSection({ plan, email, request }: Brief, name: string, body: string): Checked<AppDraft> {
  if (mentionsOwner(body, email, request)) return { ok: false, reasons: [`${name} uses a private name`] };
  const read = (raw: unknown) => readAppDraft(plan.blueprint, raw);
  if (name.startsWith(PART)) return read({ type: 'part', part: name.slice(PART.length), html: body });
  if (name === 'shell') return read({ type: 'shell', css: body.replace(/<\/?style>/g, '') });
  try { return read({ type: 'look', look: JSON.parse(body) }); } catch { return { ok: false, reasons: ['The look isn’t readable JSON'] }; }
}

/** Designs the whole app, handing over each piece as it's ready. Anything missing or refused gets one more try. */
export async function designApp(brief: Brief & Working): Promise<{ sheet: AppSheet; cost: number }> {
  const { ask, plan, email, request, signal, onDraft, onWriting, onRefused } = brief;
  const wanted = ['look', 'shell', ...plan.blueprint.parts.map(({ id }) => `${PART}${id}`)];
  const sheet: AppSheet = { look: null, shell: '', parts: {} };
  const made = new Set<string>();
  let refused = new Map<string, string[]>(), sent = new Map<string, string>();
  const take = (text: string, isDone: boolean) => {
    const { finished, writing } = sections(text, isDone);
    for (const [name, body] of finished) {
      if (made.has(name) || refused.has(name) || !wanted.includes(name)) continue;
      sent.set(name, body);
      const read = readSection(brief, name, body);
      if (!read.ok) { refused.set(name, read.reasons); onRefused?.(name, read.reasons); continue; }
      made.add(name);
      keep(sheet, read.value);
      onDraft(read.value);
    }
    if (writing?.name.startsWith(PART) && !mentionsOwner(writing.body, email, request)) onWriting(writing.name.slice(PART.length), writing.body);
  };
  const missing = () => wanted.filter(name => !made.has(name));
  let cost = 0, failure: unknown = null;
  for (const attempt of [1, 2]) {
    const again = attempt === 2 && sent.size ? `\n\nYou already designed most of this. Send only these sections again, complete:\n\n${missing().map(name => `=== ${name}\nWhat was wrong: ${refused.get(name)?.slice(0, 8).join('. ') ?? 'it was missing'}\n${sent.get(name) ?? ''}`).join('\n\n')}${sheet.look ? `\n\nYour look, for reference:\n${JSON.stringify(sheet.look)}` : ''}` : '';
    refused = new Map();
    try {
      const answer = await ask({ system: DESIGNING, input: briefFor(brief) + again, onText: text => take(text, false), signal });
      take(answer.text, true);
      cost += answer.cost;
    } catch (error) { failure = error; }
    if (signal?.aborted) throw new Error('Stopped.');
    if (!missing().length) return { sheet, cost };
  }
  const reasons = [...refused.values()].flat();
  throw failure ?? new Error(`Some parts never followed the rules: ${reasons.slice(0, 3).join('. ') || missing().join(', ')}`.slice(0, 300));
}

export function keep(sheet: AppSheet, draft: AppDraft) {
  if (draft.type === 'look') sheet.look = draft.look;
  else if (draft.type === 'shell') sheet.shell = draft.css;
  else sheet.parts[draft.part] = draft.html;
}

export type Problems = Record<string, string[]>;
const PROBLEMS_SENT = 12;

/** Sends parts that didn't measure up back to their designer, once. Returns only new versions that still follow the rules. */
export async function repairParts(brief: Brief & { sheet: AppSheet; problems: Problems; onWriting: Working['onWriting'] }): Promise<{ parts: Record<string, string>; cost: number }> {
  const { ask, sheet, problems, email, request, signal, onWriting } = brief;
  const list = Object.entries(problems).map(([id, found]) => `=== ${PART}${id}\n${sheet.parts[id]}\n\nMeasured problems in ${id}:\n${found.slice(0, PROBLEMS_SENT).map(problem => `- ${problem}`).join('\n')}`).join('\n\n');
  const input = `${briefFor(brief)}\n\nYou already designed this. These parts were measured in a browser and something is cut off, overlapping, spilling out, split mid-word or hard to read, sometimes only in a teammate's fonts and colors. Fix the causes, keep your idea, and send back only these sections, complete:\n\n${list}`;
  const writing = (text: string) => { const now = sections(text, false).writing; if (now?.name.startsWith(PART) && !mentionsOwner(now.body, email, request)) onWriting(now.name.slice(PART.length), now.body); };
  const { text, cost } = await ask({ system: DESIGNING, input, onText: writing, signal });
  const parts: Record<string, string> = {};
  for (const [name, body] of sections(text, true).finished) {
    const read = name.startsWith(PART) ? readSection(brief, name, body) : null;
    if (read?.ok && read.value.type === 'part' && Object.hasOwn(problems, read.value.part)) parts[read.value.part] = read.value.html;
  }
  return { parts, cost };
}
