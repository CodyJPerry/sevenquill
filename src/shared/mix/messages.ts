import type { Stored, TeamAnswer } from '../team-messages';
import type { MixDraft } from './changes';

export { type Team, WRONG_KEY } from '../team-messages';
export type MixChange = Stored<MixDraft>;
export type DesignAnswer = TeamAnswer<MixDraft>;
