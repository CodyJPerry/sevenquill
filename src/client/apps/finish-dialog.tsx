import { type FormEvent, useEffect, useRef, useState } from 'react';
import type { AppMix } from '../../shared/blueprint/app-mix';
import type { Blueprint } from '../../shared/blueprint/blueprint';
import type { Choice, Made } from '../../shared/blueprint/made-app';
import { LIMITS } from '../../shared/limits';
import { rememberMade } from '../saved-work';
import type { AppPageState } from './app-connection';
import { listed, WORN } from './app-mixing';

/** Which versions are showing right now, or null while anything is still missing. */
export function choiceOf({ picked, wornVersions: { colors, type, shell } }: AppMix, { parts }: Blueprint): Choice | null {
  if (!colors || !type || !shell || !parts.every(({ id }) => picked[id])) return null;
  return { colors, type, shell, parts: Object.fromEntries(parts.map(({ id }) => [id, picked[id]!.version])) };
}

/** Who made it, starting with whoever made the most. */
export function creditsOf({ picked, wornFrom }: AppMix, { parts }: Blueprint, nameOf: (designer: string) => string): string {
  const made = new Map<string, string[]>();
  const add = (designer: string | null | undefined, what: string) => { if (designer) made.set(designer, [...(made.get(designer) ?? []), what]); };
  for (const { id, title } of parts) add(picked[id]?.designer, title);
  for (const [what, label] of WORN) add(wornFrom[what], label.toLowerCase());
  const [first, ...others] = [...made].sort(([, a], [, b]) => b.length - a.length);
  if (!first) return '';
  return others.length ? `Mostly ${nameOf(first[0])}, with ${listed(others.map(([designer, things]) => `${listed(things)} by ${nameOf(designer)}`))}.` : `All of it by ${nameOf(first[0])}.`;
}

type FinishDialogProps = { pageId: string; suggested: string; credits: string; choice: Choice; made: Made | null; finishing: AppPageState['finishing']; isLive: boolean; finish: (name: string, choice: Choice) => void; onClose: () => void };

/** The last step: a name, and then the app gets a page of its own. */
export function FinishDialog({ pageId, suggested, credits, choice, made, finishing, isLive, finish, onClose }: FinishDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null), [name, setName] = useState(made?.name ?? suggested), [hasAsked, setHasAsked] = useState(false);
  useEffect(() => { dialog.current!.showModal(); dialog.current!.querySelector('input')!.select(); }, []);
  useEffect(() => {
    if (!hasAsked || finishing.state !== 'done') return;
    rememberMade(finishing.made.madeId, pageId);
    location.assign(`/made/${finishing.made.madeId}`);
  }, [hasAsked, finishing, pageId]);
  const send = (event: FormEvent) => {
    event.preventDefault();
    setHasAsked(true);
    finish(name, choice);
  };
  const isSending = hasAsked && (finishing.state === 'sending' || finishing.state === 'done');
  const problem = !isLive ? 'You’re offline. Your app will be finished when the connection is back.' : hasAsked && finishing.state === 'failed' ? finishing.reason : '';
  return (
    <dialog ref={dialog} className="finish" aria-labelledby="finish-title" onClose={onClose}>
      <form onSubmit={send}>
        <h2 id="finish-title">Name your app</h2>
        <input aria-label="Name" value={name} maxLength={LIMITS.app.nameLength} required autoComplete="off" onChange={event => setName(event.target.value)} />
        <p>{credits}</p>
        <p className="quiet">{made ? 'This updates the link it already has.' : 'It gets its own link.'} Anyone with the link can use the app, take its design brief, and start their own version from the same designers. They begin with the example data, not what you’ve entered. It lasts until nothing has changed for 30 days.</p>
        <p role="alert">{problem}</p>
        <div><button className="go" disabled={isSending || !name.trim()}>{isSending ? 'Finishing…' : 'Finish it'}</button><button type="button" className="ghost" onClick={() => dialog.current!.close()}>Keep mixing</button></div>
      </form>
    </dialog>
  );
}
