import { useState } from 'react';
import type { Author, UnsentChange } from '../../shared/changes';
import { groupPeople, sheetsOf, type Groups } from './sheets';

export type Stack = {
  groups: Groups;
  sharedIsOpen: boolean;
  sheets: readonly string[];
  /** Which sheet is chosen, counted from the bottom. */
  front: number;
  isForward: boolean;
  isClosing: boolean;
  /** Where the flat page was on screen. */
  from: DOMRect;
};

/** Whether the page is pulled apart, and which sheet is chosen. Null while it's flat. */
export function useStack() {
  const [stack, setStack] = useState<Stack | null>(null);
  const change = (part: (now: Stack) => Partial<Stack>) =>
    setStack(now => {
      if (!now) return now;
      const next = { ...now, ...part(now) };
      return { ...next, sheets: sheetsOf(next.groups, next.sharedIsOpen) };
    });

  const openShared = (sharedIsOpen: boolean) => change(() => ({ sharedIsOpen, isForward: false, front: 2 }));
  return {
    stack,
    pullApart(from: DOMRect, authors: readonly Author[], changes: readonly UnsentChange[], me: string | null, first?: string) {
      const groups = groupPeople(authors, changes, me);
      const sharedIsOpen = first !== undefined && groups.shared.includes(first);
      const sheets = sheetsOf(groups, sharedIsOpen);
      const front = first === undefined ? Math.min(2, sheets.length - 1) : sheets.indexOf(first);
      setStack({ groups, sharedIsOpen, sheets, front, isForward: first !== undefined, isClosing: false, from });
    },
    putBack: () => change(() => ({ isClosing: true, isForward: false })),
    close: () => setStack(null),
    choose: (front: number) => change(({ sheets }) => ({ front: Math.max(0, Math.min(sheets.length - 1, front)) })),
    putDown: () => change(() => ({ isForward: false })),
    toggleShared: () => openShared(!stack!.sharedIsOpen),
    /** Finds someone's sheet, opening the shared one if they're on it. False when they joined after the page was pulled apart. */
    bringForward(sheet: string): boolean {
      const sharedIsOpen = stack!.sheets.includes(sheet) ? stack!.sharedIsOpen : !stack!.sharedIsOpen;
      const front = sheetsOf(stack!.groups, sharedIsOpen).indexOf(sheet);
      if (front < 0) return false;
      change(() => ({ sharedIsOpen, front, isForward: true, isClosing: false }));
      return true;
    },
  };
}
