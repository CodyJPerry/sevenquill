import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { buildPage, type Page } from '../shared/build-page';
import type { UnsentChange } from '../shared/changes';
import { sortForPublishing } from '../shared/outcome';
import { describeChange, describeReason } from './describe';
import { FinishedPage } from './finished-page';
import { useLayout } from './layout';
import { badgeOf, capitalized, colorOf, count, whose } from './people';
import { Quill } from './quill';
import type { PageState } from './sync';

/** The page as it was when Publish was opened. Nothing that arrives later can change what gets published. */
export type Snapshot = { changes: readonly UnsentChange[]; page: Page; authorsOff: readonly string[] };

type Props = { snapshot: Snapshot; state: PageState; publish: (seqs: number[]) => void; onClose: () => void; onPublished: () => void };

const looksOf = (page: Page) => JSON.stringify(page.order.map(id => [page.sections[id]!.kind, page.sections[id]!.fields]));

export function PublishDialog({ snapshot: { changes, page, authorsOff }, state, publish, onClose, onPublished }: Props) {
  const { stored, unsent, authors, me, published, publishing, status } = state;
  const dialog = useRef<HTMLDialogElement>(null);
  const { isNarrow } = useLayout();
  const [hasAsked, setHasAsked] = useState(false);
  useEffect(() => {
    dialog.current!.showModal();
    // Starts at the top: a dialog otherwise scrolls to its first button, past the reasons.
    dialog.current!.querySelector('h2')!.focus();
    dialog.current!.scrollTop = 0;
  }, []);

  const { showing, covered, held } = useMemo(() => sortForPublishing(changes, page), [changes, page]);
  const seqByRef = useMemo(() => new Map(stored.map(change => [change.ref, change.seq])), [stored]);
  const included = [...showing, ...covered];
  const unsaved = included.filter(change => !seqByRef.has(change.ref));
  const wasRefused = unsaved.some(change => !unsent.some(({ ref }) => ref === change.ref));
  const matches = useMemo(() => {
    if (!published) return false;
    const live = new Set(published.seqs);
    return looksOf(buildPage(stored.filter(change => live.has(change.seq)))) === looksOf(page);
  }, [published, stored, page]);

  const isSending = publishing.state === 'sending';
  const problem = status !== 'live' ? 'You’re offline. Publishing needs a connection.'
    : wasRefused ? 'One of these changes couldn’t be saved. Close this and open Publish again.'
    : unsaved.length ? 'Saving your last change first…'
    : hasAsked && publishing.state === 'failed' ? publishing.reason
    : null;
  const canPublish = status === 'live' && !unsaved.length && !isSending;

  useEffect(() => {
    if (!hasAsked || publishing.state !== 'done') return;
    dialog.current!.close();
    onPublished();
  }, [hasAsked, publishing]);

  const reasonFor = (change: UnsentChange) => {
    if (authorsOff.includes(change.author)) return `${capitalized(whose(authors, change.author, me))} sheet is off`;
    const changeStatus = page.statuses.get(change.ref);
    return changeStatus ? describeReason(changeStatus, { changes, authors, me }) : 'You switched this change off';
  };

  return (
    <dialog ref={dialog} className="publish" aria-labelledby="publish-title" onClose={onClose}>
      <FinishedPage sections={page.order.map(id => page.sections[id]!)} width={isNarrow ? 104 : 236} label="The page that will go live" />
      <div>
        <h2 id="publish-title" tabIndex={-1}>{matches ? 'The live page already matches' : 'Publish what you see?'}</h2>
        <p>{matches ? 'Change something, or switch someone on or off, to publish again.' : 'This changes the live page for everyone who visits it. The draft keeps every sheet.'}</p>
        {held.length > 0 && (
          <>
            <h3>Staying in the draft</h3>
            <ul>
              {held.map(change => {
                const author = authors.find(({ id }) => id === change.author);
                return (
                  <li key={change.ref} style={{ '--author': colorOf(authors, change.author) } as CSSProperties}>
                    {author && <Quill author={author} size={24} />}
                    <span>
                      {author?.name}{author && badgeOf(author) && ` (${badgeOf(author)})`}: {describeChange(change, changes)}
                      <small className="reason">{reasonFor(change)}</small>
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {!held.length && !matches && <p>Nothing is held back.</p>}
        {covered.length > 0 && !matches && <p className="reason">{count(covered.length, 'earlier version')} {covered.length === 1 ? 'stays' : 'stay'} underneath newer ones.</p>}
        {problem && !matches && <p role="alert">{problem}</p>}
        <div className="actions">
          {!matches && <button type="button" className="go" aria-disabled={!canPublish} onClick={() => {
            if (!canPublish) return;
            setHasAsked(true);
            publish(included.map(change => seqByRef.get(change.ref)!));
          }}>{isSending ? 'Publishing…' : 'Publish to everyone'}</button>}
          <button type="button" className="ghost" onClick={() => dialog.current!.close()}>{matches ? 'Close' : 'Keep working'}</button>
          {published && <a className="ghost" href={`/live/${published.publicId}`} target="_blank" rel="noreferrer">See the live page</a>}
        </div>
      </div>
    </dialog>
  );
}
