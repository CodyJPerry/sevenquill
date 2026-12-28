const switchesKey = (pageId: string) => `sevenquill:${pageId}:designers-off`;

/** Which designers this browser has switched off on one page. It's personal, so it's never sent. */
export function loadOff(pageId: string): ReadonlySet<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(switchesKey(pageId)) ?? '[]');
    return new Set(Array.isArray(saved) ? saved.filter(id => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}
export function saveOff(pageId: string, off: ReadonlySet<string>) {
  try {
    localStorage.setItem(switchesKey(pageId), JSON.stringify([...off]));
  } catch {
    // Storage is full or blocked. The switches still work until the page is closed.
  }
}
