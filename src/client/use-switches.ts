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
