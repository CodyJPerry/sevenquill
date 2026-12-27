import { useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { buildPage } from '../shared/build-page';
import type { Author } from '../shared/changes';
import { LIMITS } from '../shared/limits';
import { flipAuthor, isSwitchedOn, type Switches } from '../shared/switches';
import { Cursors, spotUnder } from './cursors';
import { LayersPanel } from './layers-panel';
import { PageView } from './page-view';
import { PageConnection, type Notice, type PageState } from './sync';
import { useSwitches } from './use-switches';

export function Editor({ pageId }: { pageId: string }) {
  const [connection] = useState(() => {
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    return new PageConnection({ pageId, socketAddress: `${scheme}://${location.host}/api/pages/${pageId}/socket`, storage: localStorage });
  });
  const state = useSyncExternalStore(connection.subscribe, connection.getState);
  const [canvas, setCanvas] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    const online = () => connection.retryNow();
    connection.start();
    window.addEventListener('online', online);
    return () => {
      window.removeEventListener('online', online);
      connection.stop();
    };
  }, [connection]);

  const [switches, setSwitches] = useSwitches(pageId);
  const [layerReturned, setLayerReturned] = useState(false);
  const changes = useMemo(() => [...state.stored, ...state.unsent], [state.stored, state.unsent]);
  const page = useMemo(() => buildPage(changes, isSwitchedOn(switches)), [changes, switches]);

  const onSwitch = (next: Switches) => {
    setLayerReturned(false);
    setSwitches(next);
  };
  const onEdit = (section: string, field: string, value: string) => {
    // Otherwise the text would vanish the moment you finish typing it.
    const myLayerIsOff = switches.authorsOff.includes(state.me!.id);
    if (myLayerIsOff) setSwitches(flipAuthor(switches, state.me!.id));
    setLayerReturned(myLayerIsOff);
    connection.submit({ type: 'set', section, field, value });
  };

  if (state.status === 'missing') {
    return (
      <main className="message">
        <strong className="brand">Sevenquill</strong>
        <h1>This page doesn’t exist</h1>
        <p>Check that you have the whole link.</p>
        <a className="go" href="/">Start a new page</a>
      </main>
    );
  }

  const canEdit = state.me !== null && state.status !== 'busy';
  return (
    <div className="app">
      <header className="bar">
        <strong className="brand">Sevenquill</strong>
        <People authors={state.authors} me={state.me} />
      </header>
      <p className="hint" role="status">{layerReturned && state.status === 'live' ? 'Your layer was off, so it’s back on to show your edit.' : statusText(state)}</p>
      {state.loaded && !state.me && state.status !== 'busy' && <JoinForm problem={state.joinProblem} join={name => connection.join(name)} />}
      <Notices notices={state.notices} dismiss={id => connection.dismissNotice(id)} />
      <div className="workspace">
        <main>
          {state.loaded && (
            <div
              className="canvas"
              ref={setCanvas}
              onPointerMove={event => connection.moveCursor(spotUnder(event))}
              onPointerLeave={() => connection.moveCursor(null)}
            >
              <PageView
                page={page}
                authors={state.authors}
                onEdit={canEdit ? onEdit : undefined}
              />
              {canvas && <Cursors canvas={canvas} cursors={state.cursors} authors={state.authors} page={page} />}
            </div>
          )}
        </main>
        {state.loaded && <LayersPanel changes={changes} authors={state.authors} me={state.me} page={page} switches={switches} onSwitch={onSwitch} />}
      </div>
    </div>
  );
}

function statusText({ status, loaded, me, unsent }: PageState): string {
  const waiting = unsent.length === 1 ? '1 change is' : `${unsent.length} changes are`;
  if (status === 'busy') return `This page already has ${LIMITS.connectionsPerPage} people connected. You can read it, and we’ll keep trying to connect you.`;
  if (status === 'offline') return unsent.length ? `Offline. ${waiting} saved in this browser and will be sent when you’re back.` : 'Offline. Trying to reconnect.';
  if (!loaded) return 'Opening the page…';
  if (!me) return 'You’re reading a live page.';
  return unsent.length ? 'Saving…' : 'Live. Click any text to edit it. Press Enter to finish, or Escape to cancel.';
}

function People({ authors, me }: { authors: Author[]; me: Author | null }) {
  return (
    <ul className="people" aria-label="Authors">
      {authors.map(author => (
        <li key={author.id}>
          <i style={{ background: author.color }} />
          {author.name}
          {author.id === me?.id && ' (you)'}
        </li>
      ))}
    </ul>
  );
}

function JoinForm({ problem, join }: { problem: string | null; join: (name: string) => void }) {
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

function Notices({ notices, dismiss }: { notices: Notice[]; dismiss: (id: string) => void }) {
  return notices.map(notice => (
    <div key={notice.id} className="notice" role="alert">
      <p><b>Not saved.</b> {notice.reason}</p>
      {notice.text && <blockquote>{notice.text}</blockquote>}
      <button className="ghost" onClick={() => dismiss(notice.id)}>Dismiss</button>
    </div>
  ));
}
