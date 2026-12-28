import { type AppChange, type AppPick, readAppPick } from '../shared/blueprint/app-mix';
import type { Checked } from '../shared/blueprint/blueprint';
import { type AppDraft, type AppPlan, readAppDraft, readDoing, readPlan } from '../shared/blueprint/changes';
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
