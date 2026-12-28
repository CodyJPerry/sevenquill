import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { type AppPlan, type AppSheet, appSheets, type Doing } from '../../shared/blueprint/changes';
import type { FromFrame, Mix } from '../../shared/blueprint/frame-messages';
import { beliefOf, type Designer, isUnfinished, type Progress } from '../../shared/mix/designers';
import { Brand } from '../quill';
import { usePhone } from '../use-phone';
import { AppConnection, type AppPageState } from './app-connection';
import { AppFrame } from './app-frame';
import './app-page.css';

const COMPUTER = 1280, PHONE = 390;
const NO_SHEET: AppSheet = { look: null, shell: '', parts: {} };
const PROGRESS: Record<Progress, string> = {
  waiting: 'Waiting for the plan', working: 'Designing', checking: 'Being checked', done: 'Finished',
  flawed: 'Finished, but some parts still aren’t right', unchecked: 'Finished, but not checked for cut-off or unreadable text', stopped: 'Stopped early',
};

/** Watch a team design one app together, and use any of their versions. */
export function AppPage({ pageId }: { pageId: string }) {
  const [connection] = useState(() => new AppConnection({ socketAddress: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/apps/${pageId}/socket` }));
  const state = useSyncExternalStore(connection.subscribe, connection.getState);
  const [open, setOpen] = useState<string | null>(null);
  const sheets = useMemo(() => appSheets(state.changes), [state.changes]);

  useEffect(() => {
    const online = () => connection.retryNow();
    connection.start();
    window.addEventListener('online', online);
    return () => {
      window.removeEventListener('online', online);
      connection.stop();
    };
  }, [connection]);

  if (state.status === 'missing') {
    return <main className="message"><h1>This page doesn’t exist</h1><p>The link may be incomplete, or the page may have expired.</p><a className="go" href="/">Go to the start</a></main>;
  }
  const { team, plan, doing } = state;
  const choose = (id: string | null) => { setOpen(id); scrollTo({ top: 0 }); };
  return (
    <div className="app-page">
      <header className="bar"><h1><Brand /></h1><p role="status">{statusText(state)}</p></header>
      {team && (
        <main>
          <div className="app-asked">
            <h2>{plan ? plan.blueprint.name : team.request}</h2>
            <p>{plan ? plan.blueprint.about : 'First, one plan that everyone will design.'}</p>
            {plan && <p className="quiet">Asked for: {team.request}</p>}
          </div>
          {!plan && <Planning writing={doing['']?.text ?? ''} isOver={Object.values(team.progress).every(progress => !isUnfinished(progress))} />}
          {open && (
            <nav className="app-team" aria-label="Designers">
              <button onClick={() => choose(null)}>All designs</button>
              {team.designers.map(({ id, name }) => <button key={id} aria-pressed={id === open} onClick={() => choose(id)}>{name}</button>)}
            </nav>
          )}
          <ul className={open ? 'app-designs one' : 'app-designs'}>
            {team.designers.map(designer => (
              <li key={designer.id} hidden={open !== null && open !== designer.id}>
                <OneDesign {...{ designer, plan }} sheet={sheets[designer.id] ?? NO_SHEET} progress={team.progress[designer.id]!} doing={doing[designer.id]} isOpen={open === designer.id} onOpen={() => choose(designer.id)} />
              </li>
            ))}
          </ul>
          <p className="quiet app-note">These designers are AI. They were invented for this page. Using an app here is only for you, and nobody else sees it.</p>
        </main>
      )}
    </div>
  );
}

/** The plan as it's being written. This is the real text, a moment after it was typed. */
const Planning = ({ writing, isOver }: { writing: string; isOver: boolean }) => (
  <section className="app-planning" aria-label="The plan">
    <h3>{isOver ? 'The plan wasn’t finished' : 'Writing the plan'}</h3>
    <p>What each part shows, what it does, and the program that makes it work. Nothing about how it looks.</p>
    {!isOver && <pre aria-hidden="true"><span>{writing}</span></pre>}
  </section>
);

type OneDesignProps = { designer: Designer; plan: AppPlan | null; sheet: AppSheet; progress: Progress; doing: Doing | undefined; isOpen: boolean; onOpen: () => void };

function OneDesign({ designer, plan, sheet, progress, doing, isOpen, onOpen }: OneDesignProps) {
  const isPhone = usePhone();
  const [isNarrow, setNarrow] = useState(false), [resets, setResets] = useState(0), [said, setSaid] = useState('');
  const isBuilding = progress === 'waiting' || progress === 'working', isBusy = isUnfinished(progress);
  const { look, shell, parts } = sheet;
  const mix = useMemo((): Mix | null => (look ? { look, shell, parts, isBuilding } : null), [look, shell, parts, isBuilding]);
  const hear = (message: FromFrame) => {
    if (message.type === 'state') setSaid('');
    if (message.type === 'stopped') setSaid(`“${message.action}” took too long, so it was stopped. Nothing you did was lost.`);
    if (message.type === 'broken') setSaid(`This app can’t run: ${message.reason}`);
  };
  const all = plan?.blueprint.parts ?? [];
  const made = all.filter(({ id }) => id in parts).length;
  const width = isPhone || (isOpen && isNarrow) ? PHONE : COMPUTER;
  // Without a sign of life in between, the last thing said would look current after the work was done.
  const now: Doing | undefined = isBusy ? doing : { designer: designer.id, step: 'checking', part: null, text: '' };
  return (
    <article aria-label={`${designer.name}’s design`}>
      <header>
        <h3>{designer.name}</h3>
        <p>{designer.style}</p>
        <p className={`app-progress ${progress}`}>{isBusy && plan ? doingText(progress, doing, plan) : PROGRESS[progress]}</p>
      </header>
      {plan && isBusy && <ol className="app-made" aria-label={`${made} of ${all.length} parts made`}>{all.map(({ id }) => <li key={id} className={id in parts ? 'made' : doing?.part === id ? 'being-made' : ''} />)}</ol>}
      {isOpen && (
        <div className="app-tools">
          <p>{beliefOf(designer)}</p>
          {!isPhone && <><button aria-pressed={!isNarrow} onClick={() => setNarrow(false)}>Computer</button><button aria-pressed={isNarrow} onClick={() => setNarrow(true)}>Phone</button></>}
          <button onClick={() => setResets(count => count + 1)}>Start over</button>
        </div>
      )}
      {said && <p role="alert">{said}</p>}
      {plan && mix ? (
        <div className="app-stage">
          <div inert={!isOpen}><AppFrame app={plan} mix={mix} width={width} title={`${plan.blueprint.name}, designed by ${designer.name}`} resets={resets} doing={now} onMessage={hear} /></div>
          {!isOpen && <button className="app-open" onClick={onOpen}><span>Open {designer.name}’s design</span></button>}
        </div>
      ) : <div className="app-blank">{progress === 'stopped' ? 'Nothing was finished.' : plan ? 'Choosing colors and type' : beliefOf(designer)}</div>}
    </article>
  );
}

function doingText(progress: Progress, doing: Doing | undefined, { blueprint }: AppPlan): string {
  const title = blueprint.parts.find(({ id }) => id === doing?.part)?.title;
  if (progress === 'checking') {
    if (doing?.step === 'fixing') return title ? `Fixing ${title}` : 'Fixing what didn’t fit';
    return title && doing?.step === 'checking' ? `Checking ${title}` : 'Waiting to be checked';
  }
  return title && doing?.step === 'drawing' ? `Designing ${title}` : progress === 'waiting' ? 'About to start' : PROGRESS.working;
}

function statusText({ status, loaded, team, plan }: AppPageState): string {
  if (status === 'busy') return 'This page has as many viewers as it can take. It will keep trying to go live.';
  if (status === 'offline') return 'You’re offline. Trying to reconnect.';
  if (!loaded) return 'Opening the page…';
  if (!team) return 'Waiting for the designers.';
  const all = Object.values(team.progress), count = (...wanted: Progress[]) => all.filter(progress => wanted.includes(progress)).length;
  const stopped = count('stopped');
  if (!plan) return stopped === all.length ? 'The team stopped before there was a plan.' : 'The plan is being written.';
  return `${count('done', 'flawed', 'unchecked')} of ${all.length} designers finished.${stopped ? ` ${stopped} stopped early.` : ''}`;
}
