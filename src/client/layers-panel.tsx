import { useState, type CSSProperties, type ReactNode } from 'react';
import type { Page } from '../shared/build-page';
import type { Author, UnsentChange } from '../shared/changes';
import { flipChange, type Switches } from '../shared/switches';
import { describeChange, describeReason } from './describe';
import { badgeOf, capitalized, colorOf, whose } from './people';
import { Quill } from './quill';
import { Switch } from './switch';

type Props = {
  changes: readonly UnsentChange[];
  authors: readonly Author[];
  me: Author | null;
  page: Page;
  switches: Switches;
  onSwitch: (switches: Switches) => void;
  onSwitchPeople: (people: readonly string[]) => void;
  /** Brings someone's sheet to the front of the pulled-apart page. */
  onBringForward: (author: string) => void;
  /** The sheet in front, if there is one. */
  inFront: string | null;
  /** The change someone just asked to be shown. */
  found: string | null;
  /** Shown above everyone. */
  top: ReactNode;
  children: ReactNode;
};

/** Older changes fold away, so one busy person doesn't push everyone else out of reach. */
const CHANGES_SHOWN = 5;

/** Everyone on the page and everything they did, with a switch for each. The same actions as the stack, without 3D. */
export function LayersPanel(props: Props) {
  const { authors, me, top, children } = props;
  const mineFirst = [...authors].sort((a, b) => Number(b.id === me?.id) - Number(a.id === me?.id));
  return (
    <aside aria-label="People and their changes">
      {top}
      {mineFirst.map(author => <PersonLayer key={author.id} {...props} author={author} />)}
      {children}
    </aside>
  );
}

function PersonLayer({ author, changes, authors, me, page, switches, onSwitch, onSwitchPeople, onBringForward, inFront, found }: Props & { author: Author }) {
  const [showAll, setShowAll] = useState(false);
  const isMe = author.id === me?.id;
  const sheet = `${whose(authors, author.id, me)} sheet`;
  const badge = badgeOf(author);
  const own = changes.filter(change => change.author === author.id);
  const isFolded = !showAll && own.length > CHANGES_SHOWN + 1 && !own.slice(0, -CHANGES_SHOWN).some(change => change.ref === found);
  return (
    <section className={`layer ${inFront === author.id ? 'in-front' : ''}`} aria-label={capitalized(sheet)} style={{ '--author': colorOf(authors, author.id) } as CSSProperties}>
      <div className="layer-row">
        <h2>
          <button type="button" className="person" aria-label={`Bring ${sheet} forward. ${author.name}${isMe ? ' (you)' : ''}${badge ? ` ${badge}` : ''}`} onClick={() => onBringForward(author.id)}>
            <Quill author={author} size={30} />
            <span>{author.name}{isMe && ' (you)'}</span>
            {badge && <> <i className="badge">{badge}</i></>}
          </button>
        </h2>
        <Switch on={!switches.authorsOff.includes(author.id)} label={`Show ${sheet}`} flip={() => onSwitchPeople([author.id])} />
      </div>
      {own.length === 0 && <p className="reason">No changes yet.</p>}
      {(isFolded || showAll) && <button type="button" className="fold" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>{showAll ? 'Show fewer' : `Show all ${own.length} changes`}</button>}
      <ul>
        {(isFolded ? own.slice(-CHANGES_SHOWN) : own).map(change => {
          const status = page.statuses.get(change.ref);
          const reason = status && describeReason(status, { changes, authors, me });
          const label = describeChange(change, changes);
          return (
            <li key={change.ref} data-change={change.ref} className={`layer-row ${status ? '' : 'off'} ${found === change.ref ? 'found' : ''}`}>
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
}
