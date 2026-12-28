import { memo } from 'react';
import type { Look } from '../../shared/mix/changes';
import type { Designer } from '../../shared/mix/designers';
import { BLOCK_NAMES } from '../../shared/mix/picking';
import type { SheetBlock as Drawn } from '../../shared/mix/sheet';
import { BlockView } from '../blocks/block-view';

export const seedOf = (name: string, request: string) => `${name} ${request}`;

type Props = { designer: Designer; request: string; look: Look; block: Drawn; isTaken: boolean; isPoster?: boolean; onPress: (from: HTMLElement, clicks: number) => void; onReached?: () => void };

/** One block on a designer's sheet, with a button over all of it. A taken block disappears and leaves a hole in its sheet. As a poster it stays whole, and opens the page instead. */
export const SheetBlock = memo(function SheetBlock({ designer, request, look, block: { kind, layout, words }, isTaken, isPoster = false, onPress, onReached }: Props) {
  const isHole = isTaken && !isPoster;
  const state = isPoster ? `opens-page${isTaken ? ' chosen' : ''}` : isHole ? 'taken' : '';
  return (
    <div className={`pressable ${state}`}>
      <div className="drawn"><BlockView {...{ kind, layout, words, look }} seed={seedOf(designer.name, request)} /></div>
      {isHole && <b aria-hidden="true">On your page</b>}
      <button aria-pressed={isPoster ? undefined : isTaken} aria-label={isPoster ? `Open ${designer.name}’s page` : `${isTaken ? 'Put back' : 'Take'} ${designer.name}’s ${BLOCK_NAMES[kind]}`}
        onFocus={event => { if (event.currentTarget.matches(':focus-visible')) onReached?.(); }}
        onClick={event => onPress(event.currentTarget.parentElement!.firstElementChild as HTMLElement, event.detail)}>{isPoster && designer.name}</button>
    </div>
  );
});

const FLIGHT_MS = 420;
const isCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Sends a copy of a block across to your page. */
export function fly(block: HTMLElement, to: HTMLElement | null) {
  if (!to || isCalm()) return;
  const start = block.getBoundingClientRect();
  const end = to.getBoundingClientRect();
  const width = block.offsetWidth;
  const copy = document.createElement('div');
  copy.className = 'flying';
  copy.setAttribute('aria-hidden', 'true');
  copy.append(block.cloneNode(true));
  Object.assign(copy.style, { width: `${width}px`, left: `${start.left}px`, top: `${start.top}px` });
  document.body.append(copy);
  const from = { transform: `scale(${start.width / width})`, opacity: 1 };
  const landed = { transform: `translate(${end.left - start.left}px, ${end.top - start.top}px) scale(${end.width / width})`, opacity: 0.3 };
  void copy.animate([from, landed], { duration: FLIGHT_MS, easing: 'cubic-bezier(.3, .8, .3, 1)' }).finished.finally(() => copy.remove());
}

const POSTER_LANDS_MS = 200;
const EACH_WAITS_MS = 70;

/** Swings a block open from its top or left edge, like part of a folded brochure. */
export function unfold(piece: HTMLElement, { x, y, scale, order, hinge }: { x: number; y: number; scale: number; order: number; hinge: 'left' | 'top' }) {
  if (isCalm()) return;
  const turned = (degrees: number) => `translate(${x}px, ${y}px) perspective(900px) ${hinge === 'left' ? `rotateY(${degrees}deg)` : `rotateX(${-degrees}deg)`} scale(${scale})`;
  piece.animate(
    [{ transform: turned(85), opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: turned(0), opacity: 1 }],
    { duration: 460, delay: POSTER_LANDS_MS + order * EACH_WAITS_MS, easing: 'cubic-bezier(.2, .85, .3, 1)', fill: 'backwards' },
  );
}
