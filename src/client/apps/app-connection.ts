import type { AppDraft } from '../../shared/blueprint/changes';
import { TeamConnection, type TeamState } from '../team-connection';

/** Nobody can pick parts on an app page yet, so there's nothing a person can send. */
export type AppPageState = TeamState<AppDraft, never>;
export class AppConnection extends TeamConnection<AppDraft, never> {}
