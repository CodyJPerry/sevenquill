import { useSyncExternalStore } from 'react';
import type { SectionKind } from '../shared/page';

/**
 * Fixed section heights, in the page's own units. DEV-208's sheets need them to line up.
 * Some are taller than the design's, which were too short for lines filled to their limits.
 */
export type Layout = { width: number; heights: Record<SectionKind, number> };

const WIDE: Layout = { width: 860, heights: { header: 460, note: 190, stalls: 356, quote: 220, details: 226 } };
/** Drawn narrower, so text on a phone is a readable size. */
const NARROW: Layout = { width: 560, heights: { header: 430, note: 210, stalls: 474, quote: 290, details: 260 } };

const narrowScreen = matchMedia('(max-width: 700px)');
const subscribe = (changed: () => void) => {
  narrowScreen.addEventListener('change', changed);
  return () => narrowScreen.removeEventListener('change', changed);
};

export function useLayout() {
  const isNarrow = useSyncExternalStore(subscribe, () => narrowScreen.matches);
  return { layout: isNarrow ? NARROW : WIDE, isNarrow };
}
