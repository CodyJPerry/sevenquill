import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { aboveSpotBelow, buildPage } from '../shared/build-page';
import type { ChangeDraft } from '../shared/changes';
import { findCovers, versionShowing } from '../shared/covering';
import { sortForPublishing } from '../shared/outcome';
import { flipAuthor, isSwitchedOn, switchPeople } from '../shared/switches';
import { Cursors, spotUnder } from './cursors';
import { describeChange } from './describe';
import { FinishedPage } from './finished-page';
import { HistoryBar } from './history-bar';
import { LayersPanel } from './layers-panel';
import { PublishDialog, type Snapshot } from './publish-dialog';
import { loadFirstName } from './saved-work';
import { useLayout } from './layout';
import { describeCovers, lineCredit, sectionName, youWroteOver } from './names';
import { JoinForm, Notices, People, statusText } from './page-status';
import { PageView, type Picked } from './page-view';
import { capitalized, count, nameOf, whose } from './people';
import { Brand } from './quill';
import { SectionTools } from './section-tools';
import { StackView } from './stack/stack-view';
import { useStack } from './stack/use-stack';
import { PageConnection } from './sync';
import { useHistory } from './use-history';
import { useRecording } from './use-recording';
import { useCoveredEdges } from './use-covered-edges';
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
    const firstName = loadFirstName(pageId);
    if (firstName) connection.join(firstName);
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
  const history = useHistory(state.stored.length, () => say('That’s everything so far. You’re back to now.'));
  const stackControls = useStack();
  const { stack } = stackControls;
  const { isNarrow } = useLayout();
  const { past } = history;
  const everyChange = useMemo(() => [...state.stored, ...state.unsent], [state.stored, state.unsent]);
  /** Everything up to the moment being looked at. */
  const changes = useMemo(() => (past === null ? everyChange : state.stored.slice(0, past)), [everyChange, state.stored, past]);
  const page = useMemo(() => buildPage(changes, isSwitchedOn(switches)), [changes, switches]);
  const { me, authors, writing } = state;
  const isLayerOn = useCallback((author: string) => !switches.authorsOff.includes(author), [switches]);
  const [found, setFound] = useState<string | null>(null);
  const edges = useCoveredEdges();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [hasPulledApart, setHasPulledApart] = useState(false);
  const isWatching = state.status === 'live' && !stack && past === null && !snapshot;
  const recording = useRecording(state.nextRecorded, isWatching, () => connection.playNext());
  const presence = useMemo(() => {
    const { writer } = recording;
    return writer?.field ? { ...writing, [writer.author]: { section: writer.section, field: writer.field } } : writing;
  }, [writing, recording.writer]);

  // Compared only while live, so everything missed during a lost connection counts as one arrival.
  const lastSeen = useRef<number | null>(null);
  useEffect(() => {
    if (state.status !== 'live') return;
    const since = lastSeen.current;
    lastSeen.current = state.stored.at(-1)?.seq ?? 0;
    if (since === null || !me || since === lastSeen.current) return;
    const arrived = new Set(state.stored.filter(change => change.seq > since && change.author !== me.id).map(change => change.ref));
    if (!arrived.size) return;
    const covers = findCovers(everyChange, arrived, me.id, isSwitchedOn(switches));
    const text = describeCovers(covers, authors);
    if (text) say(text, (covers.mine[0] ?? covers.theirs[0])!.under.ref);
  }, [state.stored, state.status]);

  /** Goes to a change in the list of layers, where it can be switched. */
  const onShowChange = (ref: string) => {
    setFound(ref);
    const row = document.querySelector<HTMLElement>(`[data-change="${CSS.escape(ref)}"]`);
    row?.scrollIntoView({ block: 'center' });
    row?.querySelector<HTMLElement>('[role="switch"]')?.focus({ preventScroll: true });
  };

  /** Saves a change of mine. My layer has to be on, or the change would vanish the moment it's made. */
  const submit = (draft: ChangeDraft, said: string | null = null, about: string | null = null) => {
    const myLayerIsOff = switches.authorsOff.includes(me!.id);
    if (myLayerIsOff) setSwitches(flipAuthor(switches, me!.id));
    say(myLayerIsOff ? 'Your sheet was off, so it’s back on to show your edit.' : said, about);
    connection.submit(draft);
  };
  const onEdit = (section: string, field: string, value: string) => {
    const showing = versionShowing(changes, page, section, field);
    const isOverSomeone = showing !== undefined && showing.author !== me!.id;
    submit({ type: 'set', section, field, value }, isOverSomeone ? youWroteOver(nameOf(authors, showing.author)) : null, isOverSomeone ? showing.ref : null);
  };
  const onCutOff = (section: string, field: string, value: string) => {
    connection.submit({ type: 'set', section, field, value });
    say('Someone removed the section you were writing in. Your words are kept on your sheet.');
  };
  const onRemove = (section: string) => {
    const usedByKeyboard = document.activeElement?.closest('.tools');
    // Keeps words half written in this section, underneath the removal.
    (document.activeElement as HTMLElement | null)?.blur();
    const above = page.order[page.order.indexOf(section) - 1]!;
    submit({ type: 'remove', section }, `${sectionName(page, section)} removed. It’s kept on your sheet, where you can switch it back.`);
    setPicked(usedByKeyboard ? { section: above, field: null } : null);
    if (usedByKeyboard) setFocusNext({ section: above, part: 'tools' });
  };
  const onAdd = (below: string) => {
    (document.activeElement as HTMLElement | null)?.blur();
    const section = crypto.randomUUID();
    submit({ type: 'add', section, text: { title: 'A new note', body: 'Click here to write it.' }, above: aboveSpotBelow(page.order, below) }, 'Note added.');
    setFocusNext({ section, part: 'title' });
  };

  /** Switches people on or off for me alone, and says what that did. */
  const onSwitchPeople = (people: readonly string[]) => {
    const isHiding = people.some(person => !switches.authorsOff.includes(person));
    const next = switchPeople(switches, people, !isHiding);
    setSwitches(next);
    const [first] = people;
    const who = people.length > 1 ? `${people.length} people are` : first === me?.id ? 'Your sheet is' : `${nameOf(authors, first!)} is`;
    const after = buildPage(changes, isSwitchedOn(next));
    const stuck = isHiding ? changes.find(change => {
      const status = after.statuses.get(change.ref);
      return status?.kind === 'waiting' && page.statuses.get(change.ref)?.kind !== 'waiting';
    }) : undefined;
    const waits = stuck ? ` ${capitalized(whose(authors, stuck.author, me))} change is now waiting for it: ${describeChange(stuck, changes)}.` : '';
    say(`${who} ${isHiding ? 'off the page, for you only. Nothing is deleted.' : 'back on the page.'}${waits}`);
  };

  /** Publishing always starts from now, never from a moment being looked back at. */
  const openPublish = () => {
    (document.activeElement as HTMLElement | null)?.blur();
    history.backToNow();
    const { stored, unsent } = connection.getState();
    const now = [...stored, ...unsent];
    setSnapshot({ changes: now, page: buildPage(now, isSwitchedOn(switches)), authorsOff: switches.authorsOff });
  };
  const invite = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      say('Link copied. Anyone who has it can edit this page.');
    } catch {
      say(`Anyone with this link can edit: ${location.href}`);
    }
  };

  const pullApart = (first?: string) => {
    setHasPulledApart(true);
    (document.activeElement as HTMLElement | null)?.blur();
    history.backToNow();
    setPicked(null);
    stackControls.pullApart(canvas!.getBoundingClientRect(), authors, everyChange, me?.id ?? null, first);
    window.scrollTo({ top: 0, behavior: 'instant' });
    say('Pulled apart. One sheet per person.');
  };
  const onBringForward = (author: string) => {
    if (!stack) return pullApart(author);
    if (!stackControls.bringForward(author)) return say(`${nameOf(authors, author)} joined just now. Their sheet appears once the page is back together.`);
    window.scrollTo({ top: 0 });
  };
  const wasApart = useRef(false);
  useEffect(() => {
    if (!stack && wasApart.current) {
      say('Back together, with everyone you left switched on.');
      document.querySelector<HTMLElement>('.bar-below .go')?.focus({ preventScroll: true });
    }
    wasApart.current = stack !== null;
  }, [stack]);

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
        <p>Check that you have the whole link. Pages are deleted after 30 days without a change.</p>
        <a className="go" href="/">Start a new page</a>
      </main>
    );
  }

  const canEdit = me !== null && state.status !== 'busy' && past === null;
  const { held } = sortForPublishing(changes, page);
  const stackTip = switches.authorsOff.length ? 'Drag to turn the stack. Tap a sheet to bring it forward.' : 'Drag to turn the stack. Try switching someone off.';
  const othersIn = ({ section, field }: Picked) => authors.filter(author => field !== null && writing[author.id]?.section === section && writing[author.id]?.field === field).map(author => nameOf(authors, author.id)).join(' and ') || null;
  const openTools = canEdit && picked && page.sections[picked.section] ? picked : null;
  return (
    <div className="app">
      <header className="bar">
        <h1><Brand /></h1>
        <People authors={authors} me={me} />
        {me && (
          <div className="page-actions">
            <button type="button" className="ghost" onClick={invite}>Invite</button>
            {me.role === 'person' && <button type="button" className="go" onClick={openPublish}>Publish</button>}
          </div>
        )}
      </header>
      <div className={`hint ${message ? 'news' : ''}`} style={{ top: edges.top }}>
        <p role="status">{past !== null ? `Looking back: change ${past} of ${state.stored.length}. Go back to now to edit.` : (message?.text ?? (stack ? stackTip : statusText(state, { hasWritten: everyChange.some(change => change.author === me?.id), hasPulledApart, hasPublished: state.published !== null })))}</p>
        {past === null && !stack && message?.about && <button className="ghost" onClick={() => onShowChange(message.about!)}>Show it</button>}
        {state.nextRecorded && isWatching && <button className="ghost" onClick={() => recording.setPaused(!recording.isPaused)}>{recording.isPaused ? 'Resume the recordings' : 'Pause the recordings'}</button>}
      </div>
      {state.loaded && !state.me && state.status !== 'busy' && <JoinForm problem={state.joinProblem} join={name => connection.join(name)} />}
      <Notices notices={state.notices} dismiss={id => connection.dismissNotice(id)} />
      <div className="workspace">
        <main>
          {stack && <StackView controls={stackControls} {...{ page, changes, authors, me, say }} isLayerOn={isLayerOn} onSwitch={onSwitchPeople} />}
          {state.loaded && !stack && (
            <div
              className="canvas"
              ref={setCanvas}
              onPointerMove={event => connection.moveCursor(spotUnder(event))}
              onPointerLeave={() => connection.moveCursor(null)}
              onKeyDown={onPageKeyDown}
            >
              <PageView {...{ page, changes, authors, me, showWriters, onCutOff, say }} writing={presence} picked={openTools} onPick={setPicked} onWriting={line => connection.setWriting(line)} onEdit={canEdit ? onEdit : undefined} />
              {canvas && past === null && <Cursors canvas={canvas} cursors={state.cursors} writing={presence} authors={authors} page={page} />}
            </div>
          )}
          {openTools && !stack && (
            <SectionTools
              page={page}
              picked={openTools}
              credit={openTools.field === null ? null : lineCredit(page, openTools.section, openTools.field, { changes, authors, me })}
              otherHere={othersIn(openTools)}
              onShowChange={onShowChange}
              submit={submit}
              onRemove={onRemove}
              onAdd={onAdd}
              onLeave={onLeaveTools}
            />
          )}
          {state.loaded && !stack && <HistoryBar stored={state.stored} {...{ authors, me, history }} onPullApart={() => pullApart()} />}
        </main>
        {state.loaded && (
          <LayersPanel {...{ changes, authors, me, page, switches, onSwitchPeople, onBringForward, found }} onSwitch={setSwitches} top={stack && (
              <div className="now">
                <FinishedPage sections={page.order.map(id => page.sections[id]!)} width={isNarrow ? 84 : 128} label="The finished page as you have it now" />
                <p><b>The page now</b>{held.length ? `${count(held.length, 'change')} held back.` : 'Everything is showing.'}</p>
              </div>
            )} inFront={stack?.isForward ? stack.sheets[stack.front]! : null}>
            <p className="reason">Switches change your view only. Nobody else’s page moves.</p>
            {!stack && <label className="option"><input type="checkbox" checked={showWriters} onChange={event => setShowWriters(event.target.checked)} />Underline who wrote what</label>}
          </LayersPanel>
        )}
      </div>
      {snapshot && <PublishDialog snapshot={snapshot} state={state} publish={seqs => connection.publish(seqs)} onClose={() => setSnapshot(null)} onPublished={() => say('Published. The live page now matches what you saw.')} />}
    </div>
  );
}

const MESSAGE_MS = 7_000;
/** Longer when there is something to press. */
const MESSAGE_WITH_BUTTON_MS = 14_000;

/** A short message shown in place of the usual status, then cleared. */
function useMessage() {
  const [message, setMessage] = useState<{ text: string; about: string | null } | null>(null);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), message.about ? MESSAGE_WITH_BUTTON_MS : MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [message]);
  const say = useCallback((text: string | null, about: string | null = null) => setMessage(text === null ? null : { text, about }), []);
  return [message, say] as const;
}

const linesOf = (section: string) => [...document.querySelectorAll<HTMLElement>(`[data-section="${CSS.escape(section)}"] [data-line]`)];
const toolButton = () => document.querySelector<HTMLElement>('.tools [tabindex="0"]');

function selectLine(line: HTMLElement | undefined) {
  if (!line) return;
  line.focus();
  getSelection()?.selectAllChildren(line);
}
