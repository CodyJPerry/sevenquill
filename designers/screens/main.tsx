import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/grenze/latin-600.css';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/client/blocks/fonts';
import { lookStyle, PALETTES } from '../../src/client/blocks/looks';
import { beliefOf, REQUEST_LENGTH } from '../../src/shared/mix/designers';
import type { StudioState } from '../studio';
import type { Candidate } from '../team';
import './screens.css';

const NO_ANSWER = 'The designers’ program isn’t answering. Start it again with “npm run designers”.';
const PROGRESS = { waiting: 'Waiting to start', working: 'Working', done: 'Finished', stopped: 'Stopped early' };
const CHECK_EVERY_MS = 700;

async function post<T>(path: string, body: unknown): Promise<T> {
  const answer = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(response => response.json(), () => ({ problem: NO_ANSWER }));
  if (answer.problem) throw new Error(answer.problem);
  return answer as T;
}
const messageOf = (error: unknown) => (error instanceof Error ? error.message : NO_ANSWER);

function Describe({ onTeam }: { onTeam: (request: string, team: Candidate[]) => void }) {
  const [request, setRequest] = useState('');
  const [count, setCount] = useState(3);
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const cast = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      onTeam(request.trim(), (await post<{ team: Candidate[] }>('/team', { request, count })).team);
    } catch (error) {
      setProblem(messageOf(error));
      setBusy(false);
    }
  };
  return (
    <main className="describe">
      <h1>Who should design your page?</h1>
      <form onSubmit={cast}>
        <label htmlFor="request">Describe the page</label>
        <textarea id="request" value={request} maxLength={REQUEST_LENGTH} rows={3} required aria-describedby="who-sees" onChange={event => setRequest(event.target.value)} placeholder="A landing page for a weekend pottery studio" />
        <p id="who-sees" className="quiet">Anyone with the page’s link will see this description and your designers.</p>
        <fieldset><legend>Designers</legend>{[3, 6, 12].map(size => <label key={size}><input type="radio" name="count" checked={count === size} onChange={() => setCount(size)} />{size}</label>)}</fieldset>
        <button className="go" disabled={isBusy || !request.trim()}>{isBusy ? 'Finding your designers…' : 'Meet the team'}</button>
        <p role="alert">{problem}</p>
      </form>
    </main>
  );
}

function Meet({ request, team, onTeam, onBuilt, onBack }: { request: string; team: Candidate[]; onTeam: (team: Candidate[]) => void; onBuilt: () => void; onBack: () => void }) {
  const [leaving, setLeaving] = useState<string | null>(null);
  const [isStarting, setStarting] = useState(false);
  const [problem, setProblem] = useState('');
  const isBusy = isStarting || leaving !== null;
  const swap = async (designer: Candidate) => {
    setLeaving(designer.name);
    setProblem('');
    try {
      const others = team.filter(one => one !== designer);
      const found = (await post<{ team: Candidate[] }>('/team', { request, team: others, turnedDown: designer })).team.at(-1)!;
      // The new designer takes the old one's place, and everyone else keeps theirs.
      onTeam(team.map(one => (one === designer ? found : one)));
    } catch (error) {
      setProblem(messageOf(error));
    }
    setLeaving(null);
  };
  const build = async () => {
    setStarting(true);
    setProblem('');
    try {
      const { link } = await post<{ link: string }>('/build', { request, team });
      window.open(link, '_blank', 'noopener');
      onBuilt();
    } catch (error) {
      setProblem(messageOf(error));
      setStarting(false);
    }
  };
  return (
    <main className="meet">
      <div className="top">
        <div><h1>Meet your designers</h1><p className="quiet">{request}</p></div>
        <div className="buttons"><button onClick={onBack}>Start over</button><button className="go" disabled={isBusy} onClick={() => void build()}>{isStarting ? 'Starting…' : 'Start building'}</button></div>
      </div>
      <p role="alert">{problem}</p>
      <ul className="cards">{team.map((designer, i) => (
        <li key={designer.name} style={{ ...lookStyle(designer.look), animationDelay: `${i * 60}ms` }}>
          <h2>{designer.name}</h2>
          <p><b>{designer.style}</b></p>
          <p>{beliefOf(designer)}</p>
          <div className="foot">
            <span aria-hidden="true">{(['main', 'second', 'pop', 'deep'] as const).map(color => <i key={color} style={{ background: PALETTES[designer.look.palette]![color] }} />)}</span>
            <button disabled={isBusy} aria-label={`Swap ${designer.name} for someone else`} onClick={() => void swap(designer)}>{leaving === designer.name ? 'Finding someone…' : 'Swap'}</button>
          </div>
        </li>
      ))}</ul>
      <p className="quiet">Your designers are AI. They’re invented for this page.</p>
    </main>
  );
}

type Project = NonNullable<StudioState['project']>;

function Watch({ project, isBusy, refresh, onBack }: { project: Project; isBusy: boolean; refresh: () => void; onBack: () => void }) {
  const [problem, setProblem] = useState('');
  const send = async (path: string, body: unknown = {}) => {
    setProblem('');
    try {
      await post(path, body);
      refresh();
      return true;
    } catch (error) {
      setProblem(messageOf(error));
      return false;
    }
  };
  const finished = project.designers.filter(({ progress }) => progress === 'done').length;
  return (
    <main className="watch">
      <div className="top">
        <div><h1>{isBusy ? 'Your designers are working' : 'Your designers have stopped for now'}</h1><p className="quiet">{project.request}</p></div>
        <div className="buttons">{isBusy ? <button onClick={() => void send('/stop')}>Stop everyone</button> : <button onClick={onBack}>New page</button>}<a className="go" href={project.link} target="_blank" rel="noopener">Open the page</a></div>
      </div>
      <p role="status">{finished} of {project.designers.length} finished</p>
      <p role="alert">{problem}</p>
      <ul className="crew">{project.designers.map(designer => (
        <li key={designer.id}>
          <div><h2>{designer.name}</h2><p className="quiet">{designer.style}</p></div>
          <p className={designer.progress}>{PROGRESS[designer.progress]}{designer.problem && <small>{designer.problem}</small>}</p>
          <Wish name={designer.name} isFree={designer.progress === 'done' || designer.progress === 'stopped'} onWish={wish => send('/change', { designer: designer.id, wish })} />
        </li>
      ))}</ul>
      <p className="quiet">A change becomes a newer version on that designer’s own sheet.</p>
    </main>
  );
}

function Wish({ name, isFree, onWish }: { name: string; isFree: boolean; onWish: (wish: string) => Promise<boolean> }) {
  const [wish, setWish] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await onWish(wish)) setWish('');
  };
  return (
    <form onSubmit={submit}>
      <input aria-label={`Ask ${name} for a change`} placeholder="Make the header shorter" value={wish} maxLength={REQUEST_LENGTH} required onChange={event => setWish(event.target.value)} />
      <button disabled={!isFree || !wish.trim()}>Ask {name}</button>
    </form>
  );
}

function App() {
  const [state, setState] = useState<StudioState | null>(null);
  const [draft, setDraft] = useState<{ request: string; team: Candidate[] } | null>(null);
  /** A finished project stays available until the next one, but doesn't have to be on screen. */
  const [isWatching, setWatching] = useState(true);
  const refresh = useCallback(() => void fetch('/state').then(response => response.json()).then(setState, () => setState(null)), []);
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  if (!state) return <main className="describe"><p role="alert">{NO_ANSWER}</p></main>;
  if (draft) return <Meet {...draft} onTeam={team => setDraft({ ...draft, team })} onBack={() => setDraft(null)} onBuilt={() => { setDraft(null); setWatching(true); refresh(); }} />;
  if (state.project && isWatching) return <Watch project={state.project} isBusy={state.isBusy} refresh={refresh} onBack={() => setWatching(false)} />;
  return <Describe onTeam={(request, team) => setDraft({ request, team })} />;
}

createRoot(document.getElementById('root')!).render(<App />);
