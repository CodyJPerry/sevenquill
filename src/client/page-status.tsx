import type { FormEvent } from 'react';
import type { Author } from '../shared/changes';
import { LIMITS } from '../shared/limits';
import { badgeOf, count } from './people';
import { Quill } from './quill';
import type { Notice, PageState } from './sync';

/** One hint at a time. Each goes once it has been done. */
export type Done = { hasWritten: boolean; hasPulledApart: boolean; hasPublished: boolean };

function hint({ hasWritten, hasPulledApart, hasPublished }: Done): string {
  if (!hasWritten) return 'Choose any line to change it. Enter keeps it, Escape cancels.';
  if (!hasPulledApart) return 'Now pull the page apart to see whose words are whose.';
  return hasPublished ? 'Everything you do here stays in the draft until you publish.' : 'Publish when the page looks right to you.';
}

export function statusText({ status, loaded, me, unsent }: PageState, done: Done): string {
  const waiting = `${count(unsent.length, 'change')} ${unsent.length === 1 ? 'is' : 'are'}`;
  if (status === 'busy') return `This page already has ${LIMITS.connectionsPerPage} people connected. You can read it, and we’ll keep trying to connect you.`;
  if (status === 'offline') return unsent.length ? `You’re offline. ${waiting} kept in this browser until you’re back.` : 'You’re offline. Trying to reconnect.';
  if (!loaded) return 'Opening the page…';
  if (!me) return 'You’re reading a live page.';
  return unsent.length ? 'Saving…' : `Live. ${hint(done)}`;
}

export function People({ authors, me }: { authors: readonly Author[]; me: Author | null }) {
  return (
    <ul className="people" aria-label="Authors">
      {authors.map(author => (
        <li key={author.id}>
          <Quill author={author} size={24} />
          <span>{author.name}{author.id === me?.id && ' (you)'}</span>
          {badgeOf(author) && <> <i className="badge">{badgeOf(author)}</i></>}
        </li>
      ))}
    </ul>
  );
}

export function JoinForm({ problem, join }: { problem: string | null; join: (name: string) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    join(String(new FormData(event.currentTarget).get('name')));
  };
  return (
    <form className="join" onSubmit={submit}>
      <label htmlFor="name">Pick a name to start editing</label>
      <input id="name" name="name" required maxLength={LIMITS.nameLength} autoComplete="nickname" />
      <button className="go">Join</button>
      {problem && <p role="alert">{problem}</p>}
    </form>
  );
}

export function Notices({ notices, dismiss }: { notices: readonly Notice[]; dismiss: (id: string) => void }) {
  return notices.map(notice => (
    <div key={notice.id} className="notice" role="alert">
      <p><b>Not saved.</b> {notice.reason}</p>
      {notice.text && <blockquote>{notice.text}</blockquote>}
      <button className="ghost" onClick={() => dismiss(notice.id)}>Dismiss</button>
    </div>
  ));
}
