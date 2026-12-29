import type { SavedName, Start } from '../../shared/saved-builds';
import type { SharedUse } from '../apps/shared-use';
import { tokenFor, keptUseOf } from '../saved-work';

const NO_ANSWER = 'Your copy couldn’t be made. Check your connection and try again.';

/** Makes the visitor's own copy of a saved app and goes there, with whatever they've already done in it. Only comes back if something went wrong, with the reason. */
export const openCopy = (name: SavedName, start: Start, use: SharedUse) => openNew(`/api/saved/${name}`, start, use);
/** The same, starting where someone's finished app ended. */
export const openVersionOf = (madeId: string, use: SharedUse) => openNew(`/api/made/${madeId}`, {}, use);

async function openNew(address: string, body: object, use: SharedUse): Promise<string> {
  try {
    const answer = await fetch(address, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const { pageId, token, reason } = (await answer.json()) as { pageId?: string; token?: string; reason?: string };
    if (!pageId || !token) return reason ?? NO_ANSWER;
    tokenFor(pageId).save(token);
    use.keepIn(keptUseOf(pageId));
    location.assign(`/a/${pageId}`);
    return '';
  } catch {
    return NO_ANSWER;
  }
}
