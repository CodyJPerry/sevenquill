import type { ChangeDraft } from '../shared/changes';
import type { Switches } from '../shared/switches';

export type BrowserStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
export type SavedChange = { ref: string; draft: ChangeDraft; savedAt: number };

const tokenKey = (pageId: string) => `sevenquill:${pageId}:token`;
const switchesKey = (pageId: string) => `sevenquill:${pageId}:switches`;
// One entry per change, so two tabs on the same page can't overwrite each other's unsent work.
const unsentPrefix = (pageId: string) => `sevenquill:${pageId}:unsent:`;

let lastSavedAt = 0;

export const loadToken = (storage: BrowserStorage, pageId: string) => storage.getItem(tokenKey(pageId));
export const saveToken = (storage: BrowserStorage, pageId: string, token: string) => storage.setItem(tokenKey(pageId), token);

export function loadUnsent(storage: BrowserStorage, pageId: string): SavedChange[] {
  const prefix = unsentPrefix(pageId);
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(key => key?.startsWith(prefix));
  return keys.map(key => JSON.parse(storage.getItem(key!)!) as SavedChange).sort((a, b) => a.savedAt - b.savedAt);
}

export function saveUnsent(storage: BrowserStorage, pageId: string, draft: ChangeDraft): SavedChange {
  // Always increasing, so changes saved in the same millisecond keep their order.
  lastSavedAt = Math.max(Date.now(), lastSavedAt + 0.001);
  const change = { ref: crypto.randomUUID(), draft, savedAt: lastSavedAt };
  try {
    storage.setItem(unsentPrefix(pageId) + change.ref, JSON.stringify(change));
  } catch {
    // Storage is full or blocked. The change still works, but won't survive closing the tab before it's sent.
  }
  return change;
}

export const removeUnsent = (storage: BrowserStorage, pageId: string, ref: string) => storage.removeItem(unsentPrefix(pageId) + ref);

export function loadSwitches(storage: BrowserStorage, pageId: string): Switches | null {
  const saved = storage.getItem(switchesKey(pageId));
  return saved ? (JSON.parse(saved) as Switches) : null;
}

export function saveSwitches(storage: BrowserStorage, pageId: string, switches: Switches) {
  try {
    storage.setItem(switchesKey(pageId), JSON.stringify(switches));
  } catch {
    // Storage is full or blocked. The switches still work until the tab closes.
  }
}

/** Private windows can block storage. Then this browser comes back as someone new. */
export const tokenFor = (pageId: string) => ({
  load: () => { try { return loadToken(localStorage, pageId); } catch { return null; } },
  save: (token: string) => { try { saveToken(localStorage, pageId, token); } catch { /* See above. */ } },
});

/**
 * What someone did in an app, kept until they close the tab. It's never sent anywhere.
 * The page an app was mixed on and its finished page share one entry, so neither forgets what was done on the other.
 */
export const keptUseOf = (pageId: string) => {
  const key = `sevenquill:${pageId}:use`;
  return {
    load: () => { try { return sessionStorage.getItem(key); } catch { return null; } },
    save: (use: string) => { try { sessionStorage.setItem(key, use); } catch { /* Storage is full or blocked. The app still works until the page closes. */ } },
  };
};

/** Which page a finished app was mixed on. Only the browser that finished it knows, because that page's link is its key. */
const madeKey = (madeId: string) => `sevenquill:made:${madeId}`;
export const rememberMade = (madeId: string, pageId: string) => { try { localStorage.setItem(madeKey(madeId), pageId); } catch { /* The finished page only loses its way back. */ } };
export const pageOfMade = (madeId: string): string | null => { try { return localStorage.getItem(madeKey(madeId)); } catch { return null; } };
