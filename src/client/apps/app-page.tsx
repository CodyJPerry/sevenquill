import { type KeyboardEvent, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { type AppPlan, type AppSheet, appSheets, type Doing } from '../../shared/blueprint/changes';
import type { FromFrame, Mix } from '../../shared/blueprint/frame-messages';
import { sketchOf } from '../../shared/blueprint/unfinished';
import { beliefOf, type Designer, isUnfinished, type Progress } from '../../shared/mix/designers';
import { Brand } from '../quill';
import { tokenFor } from '../saved-work';
import { usePhone } from '../use-phone';
import { AppConnection, type AppPageState } from './app-connection';
import { AppFrame } from './app-frame';
import { type AppMixing, useAppMixing } from './app-mixing';
import './app-page.css';
import { choiceOf, creditsOf, FinishDialog } from './finish-dialog';
import { ALONE, COMPUTER, MixScreen, ONE_COLUMN, PHONE } from './mix-screen';
import { PlanSketch, SketchView } from './plan-sketch';
import type { SharedUse } from './shared-use';
import { useKeptUse } from './use-kept-use';
import { YourApp } from './your-app';

const NO_SHEET: AppSheet = { look: null, shell: '', parts: {} };
const PROGRESS: Record<Progress, string> = {
  waiting: 'Waiting for the plan', working: 'Designing', checking: 'Being checked', done: 'Finished',
  flawed: 'Finished, but some parts still aren’t right', unchecked: 'Finished, but not checked for cut-off or unreadable text', stopped: 'Stopped early',
};

/** Watch a team design one app together, use any of their versions, and build your own from their parts. */
export function AppPage({ pageId }: { pageId: string }) {
  const [connection] = useState(() => new AppConnection({ socketAddress: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/apps/${pageId}/socket`, token: tokenFor(pageId) }));
  const state = useSyncExternalStore(connection.subscribe, connection.getState);
  const mixing = useAppMixing(pageId, connection, state);
  const use = useKeptUse(pageId);
  const [open, setOpen] = useState<string | null>(null), [lined, setLined] = useState<string | null>(null);
  const [isTaking, setTaking] = useState(true), [isFinishing, setFinishing] = useState(false);
  /** Null until someone chooses. An app that's already mixed when the page opens is what they came for. */
  const [place, setPlace] = useState<'yours' | 'designs' | null>(null);
  const landing = useRef<HTMLDivElement>(null);
  const sheets = useMemo(() => appSheets(state.changes), [state.changes]);
  const isPhone = usePhone();
  const hasApp = !!mixing && Object.keys(mixing.mix.picked).length > 0;
  useEffect(() => { if (state.loaded) setPlace(before => before ?? (hasApp ? 'yours' : 'designs')); }, [state.loaded]);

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
  const choose = (id: string | null) => { setOpen(id); setLined(null); scrollTo({ top: 0 }); };
  const lineUp = (part: string | null) => { setLined(part); setOpen(null); };
  const isDrawing = Object.values(team?.progress ?? {}).some(progress => progress === 'waiting' || progress === 'working');
  const isYours = place === 'yours' && plan && mixing;
  const go = (next: 'yours' | 'designs') => { setPlace(next); scrollTo({ top: 0 }); };
  const choice = plan && mixing && choiceOf(mixing.mix, plan.blueprint);
  const left = plan && mixing ? plan.blueprint.parts.filter(({ id }) => !mixing.mix.picked[id]).length : 0;
  const view = open ? 'one' : lined ? 'lined' : 'wall';
  return (
    <div className={`app-page ${isYours ? 'mixing' : view}`}>
      <header className="bar app-bar">
        <h1><Brand /></h1>
        {isYours && <p className="app-name">{state.made?.name ?? plan.blueprint.name}</p>}
        <p role="status" className={isYours && state.status === 'live' ? 'only-read' : ''}>{statusText(state)}</p>
        {hasApp && <nav aria-label="Where you are"><button aria-pressed={!!isYours} onClick={() => go('yours')}>Your app</button><button aria-pressed={!isYours} onClick={() => go('designs')}>All designs</button></nav>}
        {hasApp && <button className="finish-it" disabled={!choice} onClick={() => setFinishing(true)}>{choice ? 'Finish and share' : left ? `${left} ${left === 1 ? 'part' : 'parts'} to go` : 'No look yet'}</button>}
      </header>
      {isFinishing && choice && <FinishDialog pageId={pageId} suggested={plan!.blueprint.name} credits={creditsOf(mixing!.mix, plan!.blueprint, mixing!.nameOf)} choice={choice} made={state.made} finishing={state.finishing} isLive={state.status === 'live'} finish={(name, chosen) => connection.finish(name, chosen)} onClose={() => setFinishing(false)} />}
      {isYours && <MixScreen {...{ plan, mixing, sheets, use, isPhone }} />}
      {team && place && !isYours && (
        <div className="app-columns">
          <main onKeyDown={(event: KeyboardEvent) => { if (event.key === 'Escape' && view !== 'wall') choose(null); }}>
            <div className="app-asked">
              <h2>{plan ? plan.blueprint.name : team.request}</h2>
              <p>{plan ? plan.blueprint.about : 'First, one plan that everyone will design.'}</p>
              {plan && <p className="quiet">Asked for: {team.request}</p>}
            </div>
            {!plan && <PlanSketch writing={doing['']?.text ?? ''} isOver={Object.values(team.progress).every(progress => !isUnfinished(progress))} />}
            {plan && (
              <nav className="app-team" aria-label="Views">
                <button aria-pressed={view === 'wall'} onClick={() => choose(null)}>Everyone</button>
                {isPhone && open && team.designers.map(({ id, name }) => <button key={id} aria-pressed={id === open} onClick={() => choose(id)}>{name}</button>)}
                {!open && plan.blueprint.parts.map(({ id, title }) => <button key={id} aria-pressed={id === lined} onClick={() => lineUp(id)}>{title}</button>)}
              </nav>
            )}
            <ul className="app-designs">
              {team.designers.map(designer => (
                <li key={designer.id} className={open === designer.id ? 'open' : ''} hidden={isPhone && open !== null && open !== designer.id}>
                  <OneDesign {...{ designer, plan, lined, isTaking, use, mixing, isPhone }} sheet={sheets[designer.id] ?? NO_SHEET} progress={team.progress[designer.id]!} doing={doing[designer.id]} isOpen={open === designer.id} onOpen={() => choose(designer.id)} onTaking={setTaking} onTook={from => fly(from, landing.current)} />
                </li>
              ))}
            </ul>
            <p className="quiet app-note">These designers are AI. They were invented for this app. Everyone here shares one app. What you do while using it is only for you.</p>
          </main>
          {/* While nothing is ready to take, the designs get all the room. */}
          {plan && mixing && (!isDrawing || view !== 'wall' || Object.keys(mixing.mix.picked).length > 0) && <YourApp {...{ plan, mixing, use, landing }} width={isPhone ? PHONE : COMPUTER} onOpen={() => go('yours')} />}
        </div>
      )}
    </div>
  );
}

/** Shows a part leaving for your app. */
function fly(from: HTMLElement, to: HTMLElement | null) {
  if (!to || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const start = from.getBoundingClientRect(), end = to.getBoundingClientRect(), ghost = document.createElement('div');
  ghost.className = 'app-ghost';
  Object.assign(ghost.style, { left: `${start.x}px`, top: `${start.y}px`, width: `${start.width}px`, height: `${start.height}px` });
  document.body.append(ghost);
  const shift = `translate(${end.x + end.width / 2 - start.x - start.width / 2}px, ${end.y + Math.min(end.height, innerHeight) / 2 - start.y - start.height / 2}px) scale(.12)`;
  ghost.animate([{ opacity: 0.9, transform: 'none' }, { opacity: 0.15, transform: shift }], { duration: 420, easing: 'cubic-bezier(.5,0,.2,1)' }).finished.finally(() => ghost.remove());
}

type OneDesignProps = {
  designer: Designer; plan: AppPlan | null; sheet: AppSheet; progress: Progress; doing: Doing | undefined;
  isOpen: boolean; onOpen: () => void;
  /** The one part being compared, or null. */
  lined: string | null;
  /** Pressing a part takes it. Otherwise the app can be used. */
  isTaking: boolean; onTaking: (isTaking: boolean) => void; onTook: (from: HTMLElement) => void;
  use: SharedUse; mixing: AppMixing | null; isPhone: boolean;
};

function OneDesign({ designer, plan, sheet, progress, doing, isOpen, onOpen, lined, isTaking, onTaking, onTook, use, mixing, isPhone }: OneDesignProps) {
  const [isNarrow, setNarrow] = useState(false), [said, setSaid] = useState('');
  const title = useRef<HTMLHeadingElement>(null), opener = useRef<HTMLButtonElement>(null), wasOpen = useRef(false);
  const isBuilding = progress === 'waiting' || progress === 'working', isBusy = isUnfinished(progress);
  const { look, shell, parts } = sheet;
  const mix = useMemo((): Mix | null => {
    if (!look) return null;
    if (!lined) return { look, shell, parts, isBuilding };
    return lined in parts ? { look, shell: ONE_COLUMN, parts: { [lined]: parts[lined]! } } : null;
  }, [look, shell, parts, isBuilding, lined]);
  // The button that was pressed is gone, so the keyboard needs somewhere to be.
  useEffect(() => {
    if (isOpen) title.current?.focus({ preventScroll: true });
    else if (wasOpen.current) opener.current?.focus({ preventScroll: true });
    wasOpen.current = isOpen;
  }, [isOpen]);
  const hear = (message: FromFrame) => {
    if (message.type === 'state') setSaid('');
    if (message.type === 'stopped') setSaid(`“${message.action}” took too long, so it was stopped. Nothing you did was lost.`);
    if (message.type === 'broken') setSaid(`This app can’t run: ${message.reason}`);
  };
  const all = plan?.blueprint.parts ?? [];
  const made = all.filter(({ id }) => id in parts).length;
  const linedPart = all.find(({ id }) => id === lined);
  const width = isPhone || (isOpen && isNarrow) ? PHONE : linedPart ? ALONE[linedPart.size] : COMPUTER;
  // Without a sign of life in between, the last thing said would look current after the work was done.
  const now: Doing | undefined = isBusy ? doing : { designer: designer.id, step: 'checking', part: null, text: '' };
  const takeButton = (part: string) => {
    const name = all.find(({ id }) => id === part)?.title;
    if (!mixing || !name || !(part in parts)) return null;
    const isTaken = mixing.mix.picked[part]?.designer === designer.id && !mixing.mix.picked[part].newer;
    return (
      <button className={isTaken ? 'app-take taken' : 'app-take'} aria-label={isTaken ? `In your app: ${designer.name}’s ${name}. Put it back` : `Take ${designer.name}’s ${name}`} onClick={event => {
        if (isTaken) return mixing.putBack(part);
        mixing.take(designer.id, part);
        onTook(event.currentTarget);
      }}><span>{isTaken ? 'In your app' : 'Take'}</span></button>
    );
  };
  return (
    <article aria-label={`${designer.name}’s design`}>
      <header>
        <h3 ref={title} tabIndex={-1}>{designer.name}</h3>
        <p>{designer.style}</p>
        {progress !== 'done' && <p className={`app-progress ${progress}`}>{isBusy && plan ? doingText(progress, doing, plan) : PROGRESS[progress]}</p>}
      </header>
      {plan && isBusy && <ol className="app-made" aria-label={`${made} of ${all.length} parts made`}>{all.map(({ id }) => <li key={id} className={id in parts ? 'made' : doing?.part === id ? 'being-made' : ''} />)}</ol>}
      {isOpen && <p className="app-belief">{beliefOf(designer)}</p>}
      {isOpen && (
        <div className="app-tools">
          <button aria-pressed={isTaking} onClick={() => onTaking(true)}>Take parts</button><button aria-pressed={!isTaking} onClick={() => onTaking(false)}>Use it</button>
          {!isPhone && <><i /><button aria-pressed={!isNarrow} onClick={() => setNarrow(false)}>Computer</button><button aria-pressed={isNarrow} onClick={() => setNarrow(true)}>Phone</button></>}
          <i /><button onClick={() => use.startOver()}>Start over</button>
          {mixing && made > 0 && <button className="go" onClick={() => mixing.takeAll(designer.id)}>Take everything</button>}
        </div>
      )}
      {said && isOpen && <p role="alert">{said}</p>}
      {plan && mix ? (
        <div className="app-stage" style={{ background: look?.paper }}>
          <div inert={!isOpen && !lined} className={isBuilding && !isOpen ? 'app-window' : ''}><AppFrame app={plan} mix={mix} width={width} title={`${plan.blueprint.name}, designed by ${designer.name}`} doing={lined ? undefined : now} use={use} over={lined || (isOpen && isTaking) ? takeButton : undefined} isFollowing={isBuilding && !isOpen} onMessage={hear} /></div>
          {!isOpen && !lined && <button ref={opener} className="app-open" aria-label={`Open ${designer.name}’s design`} onClick={onOpen}><span>Open {designer.name}’s design</span></button>}
        </div>
      ) : <div className="app-blank">{progress === 'stopped' ? (made ? 'This one was never made.' : 'Nothing was finished.') : lined && look ? 'Not made yet' : plan ? <div><p>Choosing colors and type</p><div aria-hidden="true"><SketchView sketch={sketchOf(plan.blueprint)} /></div></div> : beliefOf(designer)}</div>}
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
