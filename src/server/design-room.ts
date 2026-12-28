import type { Checked } from '../shared/blueprint/blueprint';
import { checkAgentDraft } from '../shared/mix/catalog';
import { type MixDraft, mayMake } from '../shared/mix/changes';
import { checkPersonDraft } from '../shared/mix/picking';
import { TeamRoom } from './team-room';

const readAs = (role: 'agent' | 'person', draft: MixDraft | null, reason: string): Checked<MixDraft> => (draft && mayMake(role, draft.type) ? { ok: true, value: draft } : { ok: false, reasons: [reason] });

/** One room per web page made of blocks. Designers fill their own sheets, and everyone else builds one shared page from them. */
export class DesignRoom extends TeamRoom<MixDraft> {
  protected override readonly cannotJoin: string = 'This page was made before mixing worked. Build a new one to mix it.';

  protected override checkTeamDraft(raw: unknown) {
    return readAs('agent', checkAgentDraft(raw), 'Designers can only add complete blocks and looks from the catalog.');
  }
  protected override checkPersonDraft(raw: unknown) {
    return readAs('person', checkPersonDraft(raw, version => this.changeByRef(version)), 'That isn’t something you can put on this page.');
  }
  /** False for the first designer pages, which tied every change to a designer. */
  protected override takesPicks() {
    return this.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'people'").toArray().length > 0;
  }
}
