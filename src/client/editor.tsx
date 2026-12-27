import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from 'react';
import { aboveSpotBelow, buildPage } from '../shared/build-page';
import type { Author, ChangeDraft } from '../shared/changes';
import { LIMITS } from '../shared/limits';
import { flipAuthor, isSwitchedOn } from '../shared/switches';
import { Cursors, spotUnder } from './cursors';
import { LayersPanel } from './layers-panel';
import { lineCredit, sectionName } from './names';
import { PageView, type Picked } from './page-view';
import { Brand, Quill } from './quill';
import { SectionTools } from './section-tools';
import { PageConnection, type Notice, type PageState } from './sync';
import { useShowWriters, useSwitches } from './use-switches';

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
  const [showWriters, setShowWriters] = useShowWriters();
  const [message, say] = useMessage();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [focusNext, setFocusNext] = useState<{ section: string; part: 'title' | 'tools' } | null>(null);
  const changes = useMemo(() => [...state.stored, ...state.unsent], [state.stored, state.unsent]);
  const page = useMemo(() => buildPage(changes, isSwitchedOn(switches)), [changes, switches]);
  const { me, authors } = state;

  /** Saves a change of mine. My layer has to be on, or the change would vanish the moment it's made. */
  const submit = (draft: ChangeDraft, said: string | null = null) => {
    const myLayerIsOff = switches.authorsOff.includes(me!.id);
    if (myLayerIsOff) setSwitches(flipAuthor(switches, me!.id));
    say(myLayerIsOff ? 'Your layer was off, so it’s back on to show your edit.' : said);
    connection.submit(draft);
  };
  const onEdit = (section: string, field: string, value: string) => submit({ type: 'set', section, field, value });
  const onCutOff = (section: string, field: string, value: string) => {
    connection.submit({ type: 'set', section, field, value });
    say('Someone removed the section you were writing in. Your words are kept on your layer.');
  };
  const onRemove = (section: string) => {
    const usedByKeyboard = document.activeElement?.closest('.tools');
    // Keeps words half written in this section, underneath the removal.
    (document.activeElement as HTMLElement | null)?.blur();
    const above = page.order[page.order.indexOf(section) - 1]!;
    submit({ type: 'remove', section }, `${sectionName(page, section)} removed. It’s kept on your layer, where you can switch it back.`);
    setPicked(usedByKeyboard ? { section: above, field: null } : null);
    if (usedByKeyboard) setFocusNext({ section: above, part: 'tools' });
  };
  const onAdd = (below: string) => {
    (document.activeElement as HTMLElement | null)?.blur();
    const section = crypto.randomUUID();
    submit({ type: 'add', section, text: { title: 'A new note', body: 'Click here to write it.' }, above: aboveSpotBelow(page.order, below) }, 'Note added.');
    setFocusNext({ section, part: 'title' });
  };

  useEffect(() => {
    if (!focusNext) return;
    if (focusNext.part === 'tools') toolButton()?.focus();
    else selectLine(linesOf(focusNext.section)[0]);
    setFocusNext(null);
  }, [focusNext]);

  /** Tab goes through a section's lines, then its tools, then on to the next section. */
  const onPageKeyDown = (event: KeyboardEvent) => {
    const section = (event.target as Element).closest<HTMLElement>('[data-section]')?.dataset.section;
    if (event.key !== 'Tab' || event.shiftKey || !section || linesOf(section).at(-1) !== event.target) return;
    const tools = toolButton();
    if (!tools) return;
    event.preventDefault();
    tools.focus();
  };
  const onLeaveTools = (direction: 'back' | 'on') => {
    const at = page.order.indexOf(picked!.section);
    const target = direction === 'back' ? linesOf(picked!.section).at(-1) : page.order[at + 1] && linesOf(page.order[at + 1]!)[0];
    if (!target) return false;
    target.focus();
    return true;
  };

  if (state.status === 'missing') {
    return (
      <main className="message">
        <Brand />
        <h1>This page doesn’t exist</h1>
        <p>Check that you have the whole link.</p>
        <a className="go" href="/">Start a new page</a>
      </main>
    );
  }

  const canEdit = me !== null && state.status !== 'busy';
  const openTools = canEdit && picked && page.sections[picked.section] ? picked : null;
  return (
    <div className="app">
      <header className="bar">
        <Brand />
        <People authors={state.authors} me={state.me} />
      </header>
      <p className="hint" role="status">{message ?? statusText(state)}</p>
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
              onKeyDown={onPageKeyDown}
            >
              <PageView {...{ page, changes, authors, me, showWriters, onCutOff, say }} picked={openTools} onPick={setPicked} onEdit={canEdit ? onEdit : undefined} />
              {canvas && <Cursors canvas={canvas} cursors={state.cursors} authors={authors} page={page} />}
            </div>
          )}
          {openTools && (
            <SectionTools
              page={page}
              picked={openTools}
              credit={openTools.field && lineCredit(page, openTools.section, openTools.field, { changes, authors, me })}
              submit={submit}
              onRemove={onRemove}
              onAdd={onAdd}
              onLeave={onLeaveTools}
            />
          )}
        </main>
        {state.loaded && (
          <LayersPanel changes={changes} authors={authors} me={me} page={page} switches={switches} onSwitch={setSwitches}>
            <label className="option"><input type="checkbox" checked={showWriters} onChange={event => setShowWriters(event.target.checked)} />Underline who wrote what</label>
          </LayersPanel>
        )}
      </div>
    </div>
  );
}

const MESSAGE_MS = 7_000;

/** A short message shown in place of the usual status, then cleared. */
function useMessage() {
  const [message, setMessage] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [message]);
  const say = useCallback((text: string | null) => setMessage(text === null ? null : { text }), []);
  return [message?.text, say] as const;
}

const linesOf = (section: string) => [...document.querySelectorAll<HTMLElement>(`[data-section="${CSS.escape(section)}"] [data-line]`)];
const toolButton = () => document.querySelector<HTMLElement>('.tools button');

function selectLine(line: HTMLElement | undefined) {
  if (!line) return;
  line.focus();
  getSelection()?.selectAllChildren(line);
}

function statusText({ status, loaded, me, unsent }: PageState): string {
  const waiting = unsent.length === 1 ? '1 change is' : `${unsent.length} changes are`;
  if (status === 'busy') return `This page already has ${LIMITS.connectionsPerPage} people connected. You can read it, and we’ll keep trying to connect you.`;
  if (status === 'offline') return unsent.length ? `Offline. ${waiting} saved in this browser and will be sent when you’re back.` : 'Offline. Trying to reconnect.';
  if (!loaded) return 'Opening the page…';
  if (!me) return 'You’re reading a live page.';
  return unsent.length ? 'Saving…' : 'Live. Choose any line to change it. Enter keeps it, Escape cancels.';
}

function People({ authors, me }: { authors: Author[]; me: Author | null }) {
  return (
    <ul className="people" aria-label="Authors">
      {authors.map(author => (
        <li key={author.id}>
          <Quill author={author} size={24} />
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
