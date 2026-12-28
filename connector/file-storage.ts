import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { BrowserStorage } from '../src/client/saved-work';

/** Does for the connector what localStorage does for a browser, so an agent keeps its sheet between sessions. */
export function fileStorage(pageId: string, folder = process.env.SEVENQUILL_HOME ?? join(homedir(), '.sevenquill')): BrowserStorage {
  const path = join(folder, `${pageId}.json`);
  const read = (): Record<string, string> => {
    try {
      return JSON.parse(readFileSync(path, 'utf8')) as Record<string, string>;
    } catch {
      return {};
    }
  };
  const write = (items: Record<string, string>) => {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    writeFileSync(path, JSON.stringify(items), { mode: 0o600 });
    // The file holds the agent's secret token for this page.
    chmodSync(path, 0o600);
  };
  return {
    get length() { return Object.keys(read()).length; },
    key: index => Object.keys(read())[index] ?? null,
    getItem: key => read()[key] ?? null,
    setItem: (key, value) => write({ ...read(), [key]: value }),
    removeItem: key => {
      const { [key]: _removed, ...rest } = read();
      write(rest);
    },
  };
}
