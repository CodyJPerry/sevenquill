import { useRef, type KeyboardEvent } from 'react';
import type { Page } from '../shared/build-page';
import type { ChangeDraft } from '../shared/changes';
import { HEADER_ID } from '../shared/page';
import { spotOneDown, spotOneUp } from '../shared/section-moves';
import { sectionName, type Credit } from './names';
import type { Picked } from './page-view';
import { useCoveredEdges } from './use-covered-edges';

type Props = {
  page: Page;
  picked: Picked;
  credit: Credit | null;
  /** Someone else who has the picked line open. */
  otherHere: string | null;
  onShowChange: (ref: string) => void;
  submit: (draft: ChangeDraft, said: string) => void;
  onRemove: (section: string) => void;
  onAdd: (below: string) => void;
  /** Goes back to the page: to the picked section's last line, or past it. */
  onLeave: (direction: 'back' | 'on') => boolean;
};

type Tool = { label: string; use: (() => void) | null };

/** What can be done to the picked section. One Tab stop, with arrow keys between buttons. */
export function SectionTools({ page, picked, credit, otherHere, onShowChange, submit, onRemove, onAdd, onLeave }: Props) {
  const bar = useRef<HTMLDivElement>(null);
  const { bottom } = useCoveredEdges();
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
    const steps: Record<string, number> = { ArrowRight: now + 1, ArrowLeft: now - 1 + buttons().length, Home: 0, End: buttons().length - 1 };
    if (event.key in steps) {
      event.preventDefault();
      buttons()[steps[event.key]! % buttons().length]!.focus();
    } else if (event.key === 'Escape' || (event.key === 'Tab' && event.shiftKey)) {
      if (onLeave('back')) event.preventDefault();
    } else if (event.key === 'Tab') {
      if (onLeave('on')) event.preventDefault();
    }
  };

  return (
    <div className="tools-rest" style={{ bottom: bottom ? 12 + bottom : 72 }}>
      {/* Pressing a button must not close the line being written, or a phone's keyboard would jump away. */}
      <div ref={bar} className="tools" role="toolbar" aria-label={`${name} tools`} onKeyDown={onKeyDown} onMouseDown={event => event.preventDefault()}>
        <p>
          <b>{name}</b>
          {credit && (
            <span>
              {credit.words}
              {credit.under && ', '}
              {credit.newestUnder ? <button type="button" className="versions" tabIndex={-1} onClick={() => onShowChange(credit.newestUnder!)}>{credit.under}</button> : credit.under}
            </span>
          )}
          {otherHere && <em>{otherHere} is writing here too. The last one to finish shows, and both are kept.</em>}
        </p>
        <div>
          {tools.map(({ label, use }, index) => (
            <button key={index} type="button" tabIndex={index === 0 ? 0 : -1} aria-disabled={!use} onClick={() => use?.()}>{label}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
