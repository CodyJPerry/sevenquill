import { type ReactNode, type Ref, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { LookPart } from '../../shared/mix/changes';
import { BLOCK_NAMES } from '../../shared/mix/picking';
import { BlockView } from '../blocks/block-view';
import type { Mixing } from './mixing';
import { seedOf } from './sheet-block';

const PARTS: readonly (readonly [LookPart, string])[] = [['colors', 'Colors'], ['type', 'Type']];
const capitalized = (text: string) => text[0]!.toUpperCase() + text.slice(1);

/** The page everyone is building, drawn at whatever width it's given. */
function MixedPage({ mixing: { mix, nameOf, request } }: { mixing: Mixing }) {
  const { look, blocks } = mix;
  return look && blocks.map(({ kind, layout, words, agent }) => <BlockView key={kind} {...{ kind, layout, words, look }} seed={seedOf(nameOf(agent), request)} />);
}

/** Your page in small, with who made each part and the choices that affect all of it. */
export function YourPage({ mixing, landing, width = 1280 }: { mixing: Mixing; landing?: Ref<HTMLDivElement>; width?: number }) {
  const { mix, designers, sheets, chosen, isOff, nameOf, putBack, wear, flip } = mixing;
  const [isFull, setFull] = useState(false);
  const isEmpty = !mix.blocks.length;
  return (
    <>
      <div className="yours-top"><h2>Your page</h2><button className="ghost" disabled={isEmpty} onClick={() => setFull(true)}>Full size</button></div>
      {mix.look && !isEmpty && (
        <div className="yours-look">{PARTS.map(([part, label]) => (
          <label key={part}>{label}
            <select value={mix.lookFrom[part]!} onChange={event => wear(part, event.target.value)}>
              {designers.filter(({ id }) => sheets[id]?.look).map(({ id, name }) => <option key={id} value={id}>{name}’s</option>)}
            </select>
          </label>
        ))}</div>
      )}
      {/* It scrolls, so the keyboard needs a way in. */}
      <div ref={landing} className="yours-mini" tabIndex={0} role="group" aria-label="Your page so far">
        {isEmpty ? <p>Take a block you like and it lands here. Mix as many designers as you want.</p> : mix.look ? <Shrunk width={width}><MixedPage mixing={mixing} /></Shrunk> : <p>Your page has no colors or type while those designers are off.</p>}
      </div>
      {!isEmpty && (
        <ul className="credits" aria-label="Who made each part">{mix.blocks.map(({ kind, agent }) => (
          <li key={kind}><span>{capitalized(BLOCK_NAMES[kind])}</span><b>{nameOf(agent)}</b><button aria-label={`Put back ${nameOf(agent)}’s ${BLOCK_NAMES[kind]}`} onClick={() => putBack(kind)}>×</button></li>
        ))}</ul>
      )}
      {chosen.length > 0 && (
        <fieldset className="switches"><legend>Show work by</legend>{chosen.map(({ id, name }) => (
          <label key={id}><input type="checkbox" checked={!isOff(id)} onChange={() => flip(id)} />{name}</label>
        ))}</fieldset>
      )}
      {isFull && <Cover label="Your page, full size" close="Back to the designers" onClose={() => setFull(false)}><MixedPage mixing={mixing} /></Cover>}
    </>
  );
}

/** Draws something at one width and shows it smaller. CSS `zoom` would be simpler, but Safari sizes these blocks' text wrongly inside it. */
function Shrunk({ width, children }: { width: number; children: ReactNode }) {
  const room = useRef<HTMLDivElement>(null);
  const drawn = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const shrink = () => {
      const scale = room.current!.clientWidth / width;
      drawn.current!.style.transform = `scale(${scale})`;
      room.current!.style.height = `${drawn.current!.offsetHeight * scale}px`;
    };
    shrink();
    const resized = new ResizeObserver(shrink);
    // The space around it, because `shrink` sets the room's own height and would set itself off again.
    resized.observe(room.current!.parentElement!);
    resized.observe(drawn.current!);
    return () => resized.disconnect();
  }, [width]);
  return <div ref={room} className="shrunk"><div ref={drawn} style={{ width }}>{children}</div></div>;
}

/** Covers the whole window until it's closed. */
export function Cover({ label, close, onClose, children }: { label: string; close: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current!.showModal(), []);
  return (
    <dialog ref={dialog} className="covering" aria-label={label} onClose={event => { if (event.target === event.currentTarget) onClose(); }}>
      <button className="go covering-close" onClick={() => dialog.current!.close()}>{close}</button>
      {children}
    </dialog>
  );
}
