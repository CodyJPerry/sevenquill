import { useState } from 'react';
import { ALL_ON, type Switches } from '../shared/switches';
import { loadSwitches, saveSwitches } from './saved-work';

/** Switches are personal: remembered in this browser for this page, and never sent anywhere. */
export function useSwitches(pageId: string) {
  const [switches, setSwitches] = useState<Switches>(() => loadSwitches(localStorage, pageId) ?? ALL_ON);
  const change = (next: Switches) => {
    setSwitches(next);
    saveSwitches(localStorage, pageId, next);
  };
  return [switches, change] as const;
}

const SHOW_WRITERS_KEY = 'sevenquill:show-writers';

/** Whether changed lines are underlined in their writer's color. One choice for every page in this browser. */
export function useShowWriters() {
  const [show, setShow] = useState(() => localStorage.getItem(SHOW_WRITERS_KEY) !== 'no');
  const change = (next: boolean) => {
    setShow(next);
    try {
      localStorage.setItem(SHOW_WRITERS_KEY, next ? 'yes' : 'no');
    } catch {
      // Storage is full or blocked. The choice still works until the tab closes.
    }
  };
  return [show, change] as const;
}
