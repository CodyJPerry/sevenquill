import { type AppChange, type AppPick, readAppPick } from '../shared/blueprint/app-mix';
import type { Checked } from '../shared/blueprint/blueprint';
import { type AppDraft, type AppPlan, readAppDraft, readDoing, readPlan } from '../shared/blueprint/changes';
import { loadSaved, readStart } from '../shared/saved-builds';
import { hashToken, randomId } from './secrets';
import { send, TeamRoom } from './team-room';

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
    const token = randomId(32), tokenHash = await hashToken(token);
    await this.create();
    this.ctx.storage.transactionSync(() => {
      const now = Date.now(), you = randomId(9);
      let seq = 0;
      const store = (author: string, draft: AppDraft | AppPick) => {
        const ref = crypto.randomUUID();
        this.sql.exec('INSERT INTO changes (seq, ref, author, at, draft) VALUES (?, ?, ?, ?, ?)', ++seq, ref, author, now, JSON.stringify(draft));
        return ref;
      };
      this.sql.exec('UPDATE page SET request = ?', build.request);
      this.sql.exec('INSERT INTO plan (blueprint, program) VALUES (?, ?)', JSON.stringify(build.blueprint), build.program);
      const picked: string[] = [];
      for (const { name: designer, style, view, look, shell, parts } of build.designs) {
        const id = randomId(9);
        this.sql.exec("INSERT INTO designers (id, name, style, view, progress) VALUES (?, ?, ?, ?, 'done')", id, designer, style, view);
        const isBase = designer === start.base;
        const made = [store(id, { type: 'look', look }), store(id, { type: 'shell', css: shell })];
        if (isBase) picked.push(...made);
        for (const [part, html] of Object.entries(parts)) {
          const ref = store(id, { type: 'part', part, html });
          if ((start.parts[part] ?? start.base) === designer) picked.push(ref);
        }
      }
      this.sql.exec('INSERT INTO people (id, token_hash, joined_at) VALUES (?, ?, ?)', you, tokenHash, now);
      store(you, { type: 'pick', versions: picked });
    });
    return token;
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
