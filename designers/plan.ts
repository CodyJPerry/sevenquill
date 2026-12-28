import type { Checked } from '../src/shared/blueprint/blueprint';
import { type AppPlan, readPlan } from '../src/shared/blueprint/changes';
import { LIMITS } from '../src/shared/limits';
import type { Ask } from './claude';
import { mentionsOwner } from './owner';
import { sections } from './sections';
import { PRIVATE } from './team';

/** What each part is given when the app opens, as text. */
export type Sample = string;
/** Runs a program somewhere safe, and says what's wrong with it or what it gives each part. */
export type TryPlan = (plan: AppPlan) => Promise<Checked<Sample>>;

const { app } = LIMITS;
const PLANNING = `You plan small working software and websites that several designers will each style in their own way. You decide what it is, what each part shows and does, and write the code that makes it work. You never decide how anything looks.
Reply with exactly two sections and nothing else. No code fences.
=== blueprint
One JSON object: {"name":short invented name,"kind":"screen | site","about":"one sentence","parts":[{"id":"lowercase letters only","title":"2 to 3 plain words","job":"one sentence: what someone does here","size":"narrow | wide | bar | full","shows":{fields},"does":[{"action":"name","with":"what it needs: one item's id, or the named form fields, or nothing"}]}]}
Every field in "shows" is "fieldName":{"type":"text | number | flag","about":"meaning"} or "fieldName":{"type":"list","about":"meaning","item":{fields}}. Names are plain letters and digits, such as isEmpty.
=== program
Plain JavaScript, no imports, no page, no network, no timers, exactly:
const start = {…};            // the first state, plain JSON, with believable example data
function show(state) { return { partId: {…fields} }; }   // everything each part needs, ready to print
const act = { name(state, value) { … } };   // changes state in place. value is a string for buttons, or an object of strings for forms

Rules:
- kind is "screen" for apps, tools and games, and "site" for a website someone scrolls through.
- A screen has 5 or 6 parts, sized narrow, wide or bar, with exactly one bar. Together they are truly useful, not a demo of features.
- A site has 6 to 8 parts from top to bottom, all sized "full". The first is a menu and opening together. At least two parts do something useful for a visitor, such as choosing, comparing or planning. Its words are finished copy, written for the visitor. Never invent facts the owner would have to take back: no history, reviews, customers, awards, numbers, guarantees, addresses or free offers. Label prices and times as examples.
- Keep every list to what fits comfortably: 7 items at most, unless the subject truly needs more. Keep labels short.
- Every part that can be acted on has at least one action. Actions in one part should visibly change others. An action that isn't possible right now changes nothing, and never throws.
- show() returns exactly the fields in the blueprint, each with its type: text is a string, number is a number, flag is true or false. Lists hold objects with an id on every item. For anything drawn as a chart give a 0 to 100 number called percent. Never return HTML, colors or styling words.
- Say what is empty: include flags such as isEmpty for lists that can run out.
- Use fixed example dates in words. Never use Date or Math.random.
- For a game, the state is the whole game and every action is one turn.
- The blueprint must stay under ${Math.floor(app.blueprintLength * 0.7)} characters and the program under ${Math.floor(app.programLength * 0.8)}.
${PRIVATE}`;

type Planning = { ask: Ask; request: string; email: string; tryPlan: TryPlan; onWriting?: (text: string) => void; signal?: AbortSignal };

/** Plans the app, with one more try if the first doesn't hold up. */
export async function planApp({ ask, request, email, tryPlan, onWriting, signal }: Planning): Promise<{ plan: AppPlan; sample: Sample; cost: number }> {
  let cost = 0, problem = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const answer = await ask({ system: PLANNING, input: `<request>${request}</request>${problem && `\nYour last try didn’t work: ${problem}. Send both sections again, fixed.`}`, onText: onWriting, signal });
    cost += answer.cost;
    const read = readAnswer(answer.text);
    if (!read.ok) { problem = read.reasons.slice(0, 12).join('. '); continue; }
    if (mentionsOwner(read.value, email, request)) { problem = 'it used a private name'; continue; }
    const tried = await tryPlan(read.value);
    if (tried.ok) return { plan: read.value, sample: tried.value, cost };
    problem = tried.reasons.slice(0, 12).join('. ');
  }
  throw new Error(`The plan didn’t work: ${problem.slice(0, 300)}`);
}

/** Every item in a list has an id, but planners often forget to say so. Designers then use one the contract doesn't mention, and are refused. */
function withIds(raw: unknown): unknown {
  if (Array.isArray(raw)) return raw.map(withIds);
  if (typeof raw !== 'object' || raw === null) return raw;
  const read = Object.fromEntries(Object.entries(raw).map(([name, value]) => [name, withIds(value)]));
  if (read.type === 'list' && typeof read.item === 'object' && read.item !== null) read.item = { id: { type: 'text' }, ...read.item };
  return read;
}

function readAnswer(text: string): Checked<AppPlan> {
  const { finished } = sections(text, true);
  try {
    return readPlan({ blueprint: withIds(JSON.parse(finished.get('blueprint') ?? '')), program: finished.get('program') });
  } catch (error) {
    return { ok: false, reasons: [`The blueprint isn’t readable JSON: ${error instanceof Error ? error.message : ''}`] };
  }
}
