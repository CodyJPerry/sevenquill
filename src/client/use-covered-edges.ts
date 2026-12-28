import { useEffect, useState } from 'react';

/** How much of the window can't be seen at the top and bottom while a phone keyboard is open. Some phones cover the page instead of shrinking it. */
export function useCoveredEdges(): { top: number; bottom: number } {
  const [edges, setEdges] = useState({ top: 0, bottom: 0 });
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const measure = () => {
      const isZoomedIn = view.scale > 1.01;
      const top = isZoomedIn ? 0 : Math.max(0, Math.round(view.offsetTop));
      const bottom = isZoomedIn ? 0 : Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop));
      setEdges(old => (old.top === top && old.bottom === bottom ? old : { top, bottom }));
    };
    const keepLineInView = () => {
      measure();
      const line = document.activeElement;
      if (line instanceof HTMLElement && line.dataset.line) line.scrollIntoView({ block: 'nearest' });
    };
    measure();
    view.addEventListener('resize', keepLineInView);
    view.addEventListener('scroll', measure);
    return () => {
      view.removeEventListener('resize', keepLineInView);
      view.removeEventListener('scroll', measure);
    };
  }, []);
  return edges;
}
