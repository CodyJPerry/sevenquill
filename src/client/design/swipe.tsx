import { useRef, useState } from 'react';
import type { BlockKind } from '../../shared/mix/changes';
import { beliefOf, type Progress } from '../../shared/mix/designers';
import type { Mixing } from './mixing';
import { fly, SheetBlock } from './sheet-block';
import { Doing } from './wall';
import { Cover, YourPage } from './your-page';

/** For phones: swipe from page to page, or scroll through one kind of block from everyone. Blocks are drawn at the phone's own width, so they can be read. */
export function Swipe({ mixing, progress, kind }: { mixing: Mixing; progress: Record<string, Progress>; kind: BlockKind | null }) {
  const { designers, sheets, request, isTaken, isOff, take, putBack, mix, said } = mixing;
  const [isOpen, setOpen] = useState(false);
  const landing = useRef<HTMLButtonElement>(null);
  const shown = designers.filter(({ id }) => !kind || sheets[id]?.blocks.some(block => block.kind === kind));
  return (
    <>
      <ul key={kind ?? 'pages'} className={kind ? 'lined-up' : 'swipe'} aria-label="Designers’ pages">{shown.map((designer, i) => {
        const { look = null, blocks = [] } = sheets[designer.id] ?? {};
        const mine = blocks.filter(block => !kind || block.kind === kind);
        return (
          // Each page scrolls by itself, so the keyboard needs a way in.
          <li key={designer.id} tabIndex={kind ? undefined : 0} aria-label={designer.name} className={isOff(designer.id) ? 'off' : undefined}>
            <h3>{designer.name}<Doing progress={progress[designer.id]!} />{!kind && <small>{i + 1} of {shown.length}</small>}</h3>
            {!kind && <p>{beliefOf(designer)}</p>}
            <article aria-label={`${designer.name}’s page`}>
              {look && mine.length ? mine.map(block => (
                <SheetBlock key={block.ref} {...{ designer, request, look, block }} isTaken={isTaken(block.ref)}
                  onPress={from => {
                    if (isTaken(block.ref)) return putBack(block.kind);
                    fly(from, landing.current);
                    take(designer.id, block.kind, block.ref);
                  }} />
              )) : <p className="empty">{progress[designer.id] === 'stopped' ? 'Nothing was finished.' : 'Nothing here yet.'}</p>}
            </article>
          </li>
        );
      })}</ul>
      <div className="phone-foot">
        <p aria-live="polite">{said || 'Tap a block to take it.'}</p>
        <button ref={landing} className="go" onClick={() => setOpen(true)}>Your page ({mix.blocks.length})</button>
      </div>
      {isOpen && <Cover label="Your page" close="Back to the designers" onClose={() => setOpen(false)}><div className="yours"><YourPage mixing={mixing} width={390} /></div></Cover>}
    </>
  );
}
