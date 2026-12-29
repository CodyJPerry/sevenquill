import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/grenze/latin-600.css';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { beliefOf, type Profile, type Progress, REQUEST_LENGTH } from '../../src/shared/mix/designers';
import type { StudioState } from '../studio';
import { WordsSketch } from './words-sketch';
import './screens.css';

const NO_ANSWER = 'The designers’ program isn’t answering. Start it again with “npm run designers”.';
const PROGRESS: Record<Progress, string> = { waiting: 'Waiting for the plan', working: 'Designing', checking: 'Being checked', done: 'Finished', flawed: 'Finished, with flaws', unchecked: 'Finished, not checked', stopped: 'Stopped early' };
const IDEAS = ['A habit tracker for marathon training', 'A tool for testing API requests', 'A website for a pottery studio', 'A small game about keeping a lighthouse lit'];
const CHECK_EVERY_MS = 700;

async function post<T>(path: string, body: unknown): Promise<T> {
  const answer = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(response => response.json(), () => ({ problem: NO_ANSWER }));
  if (answer.problem) throw new Error(answer.problem);
  return answer as T;
}
const messageOf = (error: unknown) => (error instanceof Error ? error.message : NO_ANSWER);

function Describe({ onTeam }: { onTeam: (request: string, team: Profile[]) => void }) {
  const [request, setRequest] = useState('');
  const [count, setCount] = useState(3);
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const cast = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      onTeam(request.trim(), (await post<{ team: Profile[] }>('/team', { request, count })).team);
    } catch (error) {
      setProblem(messageOf(error));
      setBusy(false);
    }
  };
  return (
    <main className="describe">
      <div className="ask">
      <h1>What should they design?</h1>
      <form onSubmit={cast}>
        <label htmlFor="request">Describe an app, website, tool or game</label>
        <textarea id="request" value={request} maxLength={REQUEST_LENGTH} rows={3} required aria-describedby="who-sees" onChange={event => setRequest(event.target.value)} placeholder="A packing planner for a family camping trip" />
        <ul className="ideas" aria-label="Ideas">{IDEAS.map(idea => <li key={idea}><button type="button" onClick={() => setRequest(idea)}>{idea}</button></li>)}</ul>
        <p id="who-sees" className="quiet">The page shows this description and your designers. It stays on this computer.</p>
        <fieldset><legend>Designers</legend>{[3, 6].map(size => <label key={size}><input type="radio" name="count" checked={count === size} onChange={() => setCount(size)} />{size}</label>)}</fieldset>
        <button className="go" disabled={isBusy || !request.trim()}>{isBusy ? 'Finding your designers…' : 'Meet the team'}</button>
        <p role="alert">{problem}</p>
      </form>
      </div>
      <WordsSketch words={request} />
    </main>
  );
}

function Meet({ request, team, onTeam, onBuilt, onBack }: { request: string; team: Profile[]; onTeam: (team: Profile[]) => void; onBuilt: () => void; onBack: () => void }) {
  const [leaving, setLeaving] = useState<string | null>(null);
  const [isStarting, setStarting] = useState(false);
  const [problem, setProblem] = useState('');
  const isBusy = isStarting || leaving !== null;
  const swap = async (designer: Profile) => {
    setLeaving(designer.name);
    setProblem('');
    try {
      const others = team.filter(one => one !== designer);
      const found = (await post<{ team: Profile[] }>('/team', { request, team: others, turnedDown: designer })).team.at(-1)!;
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
        <li key={designer.name} style={{ animationDelay: `${i * 60}ms` }}>
          <h2>{designer.name}</h2>
          <p><b>{designer.style}</b></p>
          <p>{beliefOf(designer)}</p>
          <div className="foot">
            <button disabled={isBusy} aria-label={`Swap ${designer.name} for someone else`} onClick={() => void swap(designer)}>{leaving === designer.name ? 'Finding someone…' : 'Swap'}</button>
          </div>
        </li>
      ))}</ul>
      <p className="quiet">Your designers are AI. They’re invented for this app.</p>
    </main>
  );
}

type Project = NonNullable<StudioState['project']>;

function Watch({ project, isBusy, refresh, onBack }: { project: Project; isBusy: boolean; refresh: () => void; onBack: () => void }) {
  const [problem, setProblem] = useState('');
  const stop = async () => {
    setProblem('');
    try {
      await post('/stop', {});
      refresh();
    } catch (error) {
      setProblem(messageOf(error));
    }
  };
  const finished = project.designers.filter(({ progress }) => progress === 'done' || progress === 'flawed' || progress === 'unchecked').length;
  const { took: { all }, cost } = project;
  return (
    <main className="watch">
      <div className="top">
        <div><h1>{!isBusy ? project.name ?? 'Your team has stopped' : project.isPlanning ? 'Planning the app' : `Designing ${project.name}`}</h1><p className="quiet">{project.request}</p></div>
        <div className="buttons">{isBusy ? <button onClick={() => void stop()}>Stop everyone</button> : <button onClick={onBack}>New app</button>}<a className="go" href={project.link} target="_blank" rel="noopener">{isBusy ? 'Watch it live' : 'Open the page'}</a></div>
      </div>
      <p role="status">{finished} of {project.designers.length} finished{all !== undefined && ` in ${all} seconds. Claude Code puts this at $${cost.toFixed(2)} of your plan.`}</p>
      <p role="alert">{problem || project.problem}</p>
      <ul className="crew">{project.designers.map(designer => (
        <li key={designer.id}>
          <div><h2>{designer.name}</h2><p className="quiet">{designer.style}</p></div>
          <p className={designer.progress}>{PROGRESS[designer.progress]}{designer.problem && <small>{designer.problem}</small>}</p>
        </li>
      ))}</ul>
    </main>
  );
}

function App() {
  const [state, setState] = useState<StudioState | null>(null);
  const [draft, setDraft] = useState<{ request: string; team: Profile[] } | null>(null);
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
