import type { AppPick } from '../../shared/blueprint/app-mix';
import type { AppDraft } from '../../shared/blueprint/changes';
import { TeamConnection, type TeamState } from '../team-connection';

export type AppPageState = TeamState<AppDraft, AppPick>;
export class AppConnection extends TeamConnection<AppDraft, AppPick> {}
