import { type AppChange, type AppPick, readAppPick } from '../shared/blueprint/app-mix';
import type { Checked } from '../shared/blueprint/blueprint';
import { type AppDraft, type AppPlan, readAppDraft, readDoing, readPlan } from '../shared/blueprint/changes';
import { type Choice, finishApp, type Made, readChoice } from '../shared/blueprint/made-app';
import { LIMITS } from '../shared/limits';
import { type Designer, isUnfinished, type Progress } from '../shared/mix/designers';
import { loadSaved, readStart } from '../shared/saved-builds';
import { hashToken, randomId } from './secrets';
import { send, TeamRoom } from './team-room';

/** Everything a new page needs to start from somewhere else. `choice` is what its owner begins with. */
type Beginning = { request: string; plan: AppPlan; designers: (Designer & { progress: Progress })[]; changes: { ref: string; author: string; draft: AppDraft }[]; choice: string[] };
const MADE_KEY = 'made', PUBLIC_ID_BYTES = 16;

/**
 * One room per designed app. It holds one plan that never changes, and every designer's version of each part, and what people picked from them.
 * It checks all of it against the blueprint itself, whatever the helper says. It never runs the program: only a sealed frame does.
 */
export class AppRoom extends TeamRoom<AppDraft | AppPick> {
  protected override setUp() {
    this.sql.exec(`
      CREATE TABLE plan (blueprint TEXT NOT NULL, program TEXT NOT NULL);
      CREATE TRIGGER plan_never_altered BEFORE UPDATE ON plan BEGIN SELECT RAISE(ABORT, 'a plan is never altered'); END;
    `);
  }
  protected override plan(): AppPlan | null {
    const row = this.sql.exec<{ blueprint: string; program: string }>('SELECT blueprint, program FROM plan').toArray()[0];
    return row ? { blueprint: JSON.parse(row.blueprint) as AppPlan['blueprint'], program: row.program } : null;
  }

  /**
   * Fills a new page with a build made earlier, and makes the visitor's first pick for them. Returns the visitor's own token.
   * Only the name of the build comes from outside. The designs are this server's own copy, and nobody ever gets the team key.
   */
  async copy(name: string, rawStart: unknown): Promise<string | null> {
    const build = await loadSaved(name), start = build && readStart(build, rawStart);
    if (!build || !start) return null;
    const changes: Beginning['changes'] = [], choice: string[] = [];
    const designers = build.designs.map(({ name, style, view, look, shell, parts }) => {
      const id = randomId(9);
      const store = (draft: AppDraft, isChosen: boolean) => {
        const ref = crypto.randomUUID();
        changes.push({ ref, author: id, draft });
        if (isChosen) choice.push(ref);
      };
      store({ type: 'look', look }, name === start.base);
      store({ type: 'shell', css: shell }, name === start.base);
      for (const [part, html] of Object.entries(parts)) store({ type: 'part', part, html }, (start.parts[part] ?? start.base) === name);
      return { id, name, style, view, progress: 'done' as const };
    });
    return this.begin({ request: build.request, plan: { blueprint: build.blueprint, program: build.program }, designers, changes, choice });
  }

  /** Fills a new page from the one a finished app was mixed on, starting where that app ended. */
  async copyFrom(source: string): Promise<string | null> {
    const beginning = await this.env.APP.getByName(source).beginning();
    return beginning && this.begin(beginning);
  }

  /** What another page may start from: what was designed, and the finished app's own choices. Nothing about who was here. */
  beginning(): Beginning | null {
    const finished = this.ctx.storage.kv.get<Made & { choice: Choice }>(MADE_KEY), plan = finished && this.plan(), team = finished && this.team();
    if (!finished || !plan || !team) return null;
    const { parts, colors, type, shell } = finished.choice;
    const changes = this.sql.exec<{ ref: string; author: string; draft: string }>('SELECT ref, author, draft FROM changes WHERE author IN (SELECT id FROM designers) ORDER BY seq').toArray();
    return {
      request: team.request, plan,
      // Nobody is working on the new page, whatever they were doing on this one.
      designers: team.designers.map(designer => { const progress = team.progress[designer.id]!; return { ...designer, progress: isUnfinished(progress) ? 'stopped' : progress }; }),
      changes: changes.map(({ ref, author, draft }) => ({ ref, author, draft: JSON.parse(draft) as AppDraft })),
      choice: [colors, type, shell, ...Object.values(parts)],
    };
  }

  /** Stores everything at once, so nobody can open a page that's half there. Returns its owner's token. */
  private async begin({ request, plan, designers, changes, choice }: Beginning): Promise<string> {
    const token = randomId(32), tokenHash = await hashToken(token);
    await this.create();
    this.ctx.storage.transactionSync(() => {
      const now = Date.now(), you = randomId(9);
      let seq = 0;
      const store = (author: string, draft: AppDraft | AppPick, ref: string = crypto.randomUUID()) => void this.sql.exec('INSERT INTO changes (seq, ref, author, at, draft) VALUES (?, ?, ?, ?, ?)', ++seq, ref, author, now, JSON.stringify(draft));
      this.sql.exec('UPDATE page SET request = ?', request);
      this.sql.exec('INSERT INTO plan (blueprint, program) VALUES (?, ?)', JSON.stringify(plan.blueprint), plan.program);
      for (const { id, name, style, view, progress } of designers) this.sql.exec('INSERT INTO designers (id, name, style, view, progress) VALUES (?, ?, ?, ?, ?)', id, name, style, view, progress);
      for (const { ref, author, draft } of changes) store(author, draft, ref);
      this.sql.exec('INSERT INTO people (id, token_hash, joined_at) VALUES (?, ?, ?)', you, tokenHash, now);
      // Colors and type can come from different people, so each is chosen by name.
      const typeOf = new Map(changes.map(({ ref, draft }) => [ref, draft.type]));
      const [colors, type] = choice.filter(ref => typeOf.get(ref) === 'look');
      store(you, { type: 'pick', versions: choice.filter(ref => ref !== type || type === colors).filter((ref, i, all) => all.indexOf(ref) === i) });
      if (type && type !== colors) store(you, { type: 'wear', what: 'type', version: type });
    });
    return token;
  }

  protected override made(): Made | null {
    const finished = this.ctx.storage.kv.get<Made & { choice: Choice }>(MADE_KEY);
    return finished ? { madeId: finished.madeId, name: finished.name, at: finished.at } : null;
  }
  private isFinishing = false;

  /** Builds the finished app from what's stored here, so nobody can put out work that no designer on this page made. */
  protected override async finish(socket: WebSocket, _person: string, message: Record<string, unknown>) {
    const refuse = (reasons: string[]) => send(socket, { kind: 'finish-refused', reason: reasons.join(' ') });
    const plan = this.plan(), team = this.team(), before = this.made(), now = Date.now();
    if (!plan || !team) return refuse(['There’s nothing to finish yet.']);
    if (this.isFinishing || now - (before?.at ?? 0) < LIMITS.publishGapMs) return refuse(['This app was finished a moment ago. Try again in a few seconds.']);
    const choice = readChoice(plan.blueprint, message.choice);
    if (!choice.ok) return refuse(choice.reasons);
    const app = finishApp(message.name, plan, team, choice.value, ref => this.changeByRef(ref) as AppChange | null, now);
    if (!app.ok) return refuse(app.reasons);
    const made: Made = { madeId: before?.madeId ?? randomId(PUBLIC_ID_BYTES), name: app.value.name, at: now };
    this.isFinishing = true;
    try {
      await this.env.PUBLIC.getByName(made.madeId).finish(app.value, this.ctx.id.name!);
    } catch {
      return refuse(['Your app couldn’t get its link, so nothing has changed. Try again.']);
    } finally {
      this.isFinishing = false;
    }
    this.ctx.storage.kv.put(MADE_KEY, { ...made, choice: choice.value });
    this.sendToOthers(socket, { kind: 'made', made, isYours: false });
    send(socket, { kind: 'made', made, isYours: true });
  }
  protected override async tidyUp() {
    const made = this.made();
    if (made) await this.env.PUBLIC.getByName(made.madeId).remove();
  }

  protected override checkTeamDraft(raw: unknown): Checked<AppDraft> {
    const plan = this.plan();
    return plan ? readAppDraft(plan.blueprint, raw) : { ok: false, reasons: ['The plan has to come first'] };
  }
  protected override checkPersonDraft(raw: unknown): Checked<AppPick> {
    const plan = this.plan();
    return plan ? readAppPick(plan.blueprint, raw, ref => this.changeByRef(ref) as AppChange | null) : { ok: false, reasons: ['There’s nothing to pick yet'] };
  }

  protected override receiveFromTeam(socket: WebSocket, message: Record<string, unknown>) {
    if (message.kind === 'plan') return this.receivePlan(socket, message);
    if (message.kind === 'doing') {
      const doing = readDoing(message.doing);
      if (doing && (doing.designer === null || this.team()?.designers.some(({ id }) => id === doing.designer))) this.sendToAll({ kind: 'doing', doing });
    }
  }

  private receivePlan(socket: WebSocket, message: Record<string, unknown>) {
    const refuse = (reason: string) => send(socket, { kind: 'refused', ref: null, reason });
    if (this.plan()) return refuse('This page already has its plan.');
    const read = readPlan(message);
    if (!read.ok) return refuse(read.reasons.join('. ').slice(0, 1000));
    const { blueprint, program } = read.value;
    this.sql.exec('INSERT INTO plan (blueprint, program) VALUES (?, ?)', JSON.stringify(blueprint), program);
    this.sendToAll({ kind: 'plan', blueprint, program });
  }
}
