import type { CSSProperties, ReactNode } from 'react';
import type { Page } from '../shared/build-page';
import type { Author, UnsentChange } from '../shared/changes';
import { flipAuthor, flipChange, type Switches } from '../shared/switches';
import { describeChange, describeReason } from './describe';
import { pigmentOf } from './pigments';
import { Quill } from './quill';

type Props = {
  changes: readonly UnsentChange[];
  authors: readonly Author[];
  me: Author | null;
  page: Page;
  switches: Switches;
  onSwitch: (switches: Switches) => void;
  children: ReactNode;
};

/** A plain list for now. The pulled-apart Layers view is DEV-208. */
export function LayersPanel({ changes, authors, me, page, switches, onSwitch, children }: Props) {
  const mineFirst = [...authors].sort((a, b) => Number(b.id === me?.id) - Number(a.id === me?.id));
  return (
    <aside aria-label="Layers">
      {mineFirst.map(author => {
        const isMe = author.id === me?.id;
        const layerOn = !switches.authorsOff.includes(author.id);
        const own = changes.filter(change => change.author === author.id);
        return (
          <section key={author.id} className="layer" aria-label={isMe ? 'Your layer' : `${author.name}’s layer`} style={{ '--author': pigmentOf(author).color } as CSSProperties}>
            <div className="layer-row">
              <h2><Quill author={author} size={30} />{author.name}{isMe && ' (you)'}</h2>
              <Switch on={layerOn} label={isMe ? 'Show your layer' : `Show ${author.name}’s layer`} flip={() => onSwitch(flipAuthor(switches, author.id))} />
            </div>
            {own.length === 0 && <p className="reason">No changes yet.</p>}
            <ul>
              {own.map(change => {
                const status = page.statuses.get(change.ref);
                const reason = status && describeReason(status, { changes, authors, me });
                const label = describeChange(change, changes);
                return (
                  <li key={change.ref} className={`layer-row ${status ? '' : 'off'}`}>
                    <div>
                      {label}
                      {reason && <p className="reason">{reason}</p>}
                    </div>
                    <Switch on={!switches.changesOff.includes(change.ref)} label={`Show change: ${label}`} flip={() => onSwitch(flipChange(switches, change.ref))} />
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {children}
    </aside>
  );
}

function Switch({ on, label, flip }: { on: boolean; label: string; flip: () => void }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" onClick={flip}><i /></button>;
}
