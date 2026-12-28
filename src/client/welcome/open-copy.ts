import type { SavedName, Start } from '../../shared/saved-builds';
import { tokenFor } from '../saved-work';

const NO_ANSWER = 'Your copy couldn’t be made. Check your connection and try again.';

/** Makes the visitor's own copy of a saved app and goes there. Only comes back if something went wrong, with the reason. */
export const openCopy = (name: SavedName, start: Start) => openNew(`/api/saved/${name}`, start);
/** The same, starting where someone's finished app ended. */
export const openVersionOf = (madeId: string) => openNew(`/api/made/${madeId}`, {});

async function openNew(address: string, body: object): Promise<string> {
  try {
    const answer = await fetch(address, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const { pageId, token, reason } = (await answer.json()) as { pageId?: string; token?: string; reason?: string };
    if (!pageId || !token) return reason ?? NO_ANSWER;
    tokenFor(pageId).save(token);
    location.assign(`/a/${pageId}`);
    return '';
  } catch {
    return NO_ANSWER;
  }
}
