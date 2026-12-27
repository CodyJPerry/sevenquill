import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Page } from '../shared/build-page';
import type { ChangeDraft } from '../shared/changes';
import { HEADER_ID } from '../shared/page';
import { spotOneDown, spotOneUp } from '../shared/section-moves';
import { sectionName } from './names';
import type { Picked } from './page-view';

type Props = {
  page: Page;
  picked: Picked;
  credit: string | null;
  submit: (draft: ChangeDraft, said: string) => void;
  onRemove: (section: string) => void;
  onAdd: (below: string) => void;
  /** Goes back to the page: to the picked section's last line, or past it. */
  onLeave: (direction: 'back' | 'on') => boolean;
};

type Tool = { label: string; use: (() => void) | null };

/** What can be done to the picked section. One Tab stop, with arrow keys between buttons. */
export function SectionTools({ page, picked, credit, submit, onRemove, onAdd, onLeave }: Props) {
  const bar = useRef<HTMLDivElement>(null);
  const keyboardInset = useKeyboardInset();
  const { section } = picked;
  const name = sectionName(page, section);
  const move = (above: string[] | null, way: string) => above && (() => submit({ type: 'move', section, above }, `${name} moved ${way}.`));
  const isNight = page.sections[HEADER_ID]!.fields.scene === 'night';

  const tools: Tool[] = section === HEADER_ID
    ? [{ label: isNight ? 'Make it day' : 'Make it night', use: () => submit({ type: 'set', section, field: 'scene', value: isNight ? 'day' : 'night' }, isNight ? 'It’s day now.' : 'It’s night now.') }]
    : [
        { label: 'Up', use: move(spotOneUp(page.order, section), 'up') },
        { label: 'Down', use: move(spotOneDown(page.order, section), 'down') },
        { label: 'Remove', use: () => onRemove(section) },
      ];
  tools.push({ label: 'Add a note', use: () => onAdd(section) });

  const buttons = () => [...bar.current!.querySelectorAll('button')];
  const onKeyDown = (event: KeyboardEvent) => {
    const now = buttons().indexOf(event.target as HTMLButtonElement);
    const steps: Record<string, number> = { ArrowRight: now + 1, ArrowLeft: now - 1 + tools.length, Home: 0, End: tools.length - 1 };
    if (event.key in steps) {
      event.preventDefault();
      buttons()[steps[event.key]! % tools.length]!.focus();
    } else if (event.key === 'Escape' || (event.key === 'Tab' && event.shiftKey)) {
      if (onLeave('back')) event.preventDefault();
    } else if (event.key === 'Tab') {
      if (onLeave('on')) event.preventDefault();
    }
  };

  return (
    <div className="tools-rest" style={{ bottom: 12 + keyboardInset }}>
      {/* Pressing a button must not close the line being written, or a phone's keyboard would jump away. */}
      <div ref={bar} className="tools" role="toolbar" aria-label={`${name} tools`} onKeyDown={onKeyDown} onMouseDown={event => event.preventDefault()}>
        <p><b>{name}</b>{credit && <span>{credit}</span>}</p>
        <div>
          {tools.map(({ label, use }, index) => (
            <button key={index} type="button" tabIndex={index === 0 ? 0 : -1} aria-disabled={!use} onClick={() => use?.()}>{label}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** How much of the window's bottom a phone keyboard covers. Some phones cover the page instead of shrinking it. */
function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const measure = () => {
      const isZoomedIn = view.scale > 1.01;
      setInset(isZoomedIn ? 0 : Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop)));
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
  return inset;
}
