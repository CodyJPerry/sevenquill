import type { AgentDraft, PersonDraft } from '../../shared/mix/changes';
import { TeamConnection, type TeamState } from '../team-connection';

export type DesignState = TeamState<AgentDraft, PersonDraft>;
export class DesignConnection extends TeamConnection<AgentDraft, PersonDraft> {}
