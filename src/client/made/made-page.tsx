import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { designBrief, referenceFiles, starterPrompt } from '../../shared/blueprint/design-brief';
import type { MadeApp } from '../../shared/blueprint/made-app';
import { bringFontToPage } from '../apps/app-fonts';
import { AppFrame } from '../apps/app-frame';
import { WORN } from '../apps/app-mixing';
import { lookStyle } from '../apps/look-style';
import { COMPUTER, PHONE } from '../apps/mix-screen';
import { useKeptUse } from '../apps/use-kept-use';
import { Brand } from '../quill';
import { pageOfMade } from '../saved-work';
import { usePhone } from '../use-phone';
import { openVersionOf } from '../welcome/open-copy';
import './made-page.css';
import { buildPreview } from './preview';
import { zip } from './zip';

const COPIED_MS = 2500;

/** A finished app at its own address. Anyone can use it, take its design to their own agent, or start a version of their own. */
export function MadePage({ madeId }: { madeId: string }) {
  const [app, setApp] = useState<MadeApp | 'loading' | 'missing' | 'failed'>('loading');
  const load = useCallback(async () => {
    setApp('loading');
    try {
      const answer = await fetch(`/api/made/${madeId}`);
      if (answer.status === 404) return setApp('missing');
      if (!answer.ok) throw new Error(`Status ${answer.status}`);
      const made = (await answer.json()) as MadeApp;
      document.title = made.name;
      setApp(made);
    } catch {
      setApp('failed');
    }
  }, [madeId]);
  useEffect(() => void load(), [load]);
  if (app === 'loading') return <main className="message" aria-busy="true"><p role="status">Opening the app…</p></main>;
  if (app === 'missing') return <main className="message"><Brand /><h1>This app isn’t here</h1><p>Check that you have the whole link. Finished apps go away after 30 days without a change.</p><a className="go" href="/">See what Sevenquill does</a></main>;
  if (app === 'failed') return <main className="message"><Brand /><h1>The app couldn’t be opened</h1><p>Check your connection and try again.</p><button className="go" onClick={load}>Try again</button></main>;
  return <Finished app={app} madeId={madeId} />;
}

function Finished({ app, madeId }: { app: MadeApp; madeId: string }) {
  const { name, blueprint, look, shell, parts, credits, designers } = app;
  const mixedOn = pageOfMade(madeId), use = useKeptUse(mixedOn ?? madeId), isPhone = usePhone(), [problem, setProblem] = useState(''), [isStarting, setStarting] = useState(false);
  const mix = useMemo(() => ({ look, shell, parts }), [look, shell, parts]), link = `${location.origin}/made/${madeId}`;
  useEffect(() => { void bringFontToPage(look.display); void bringFontToPage(look.text); }, [look]);
  const start = async () => {
    setStarting(true);
    const reason = await openVersionOf(madeId, use);
    if (reason) { setProblem(reason); setStarting(false); }
  };
  const toBuild = () => { const title = document.getElementById('build-title')!; title.closest('section')!.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); title.focus({ preventScroll: true }); };
  return (
    <div className="made">
      <main aria-label={name} style={{ background: look.paper }}><AppFrame app={app} mix={mix} width={isPhone ? PHONE : COMPUTER} title={name} use={use} /></main>
      <div className="made-bar" role="region" aria-label="About this app">
        <div><h1>{name}</h1><span>designed by {designers.length} AI {designers.length === 1 ? 'designer' : 'designers'}</span><button className="made-again" onClick={() => use.startOver()}>Start over</button></div>
        <Copy words={link} className="ghost">Copy link</Copy>
        <button className="ghost" disabled={isStarting} onClick={() => void start()}>{isStarting ? 'Making yours…' : 'Make your own version'}</button>
        <button className="build-it" onClick={toBuild}>Build it for real</button>
        {problem && <p role="alert">{problem}</p>}
      </div>
      <Build app={app} link={link} madeId={madeId} />
      <section className="made-credits" aria-labelledby="credits-title">
        <h2 id="credits-title">Who made {name}</h2>
        <dl>{blueprint.parts.map(({ id, title }) => <div key={id}><dt>{title}</dt><dd>{credits.parts[id]}</dd></div>)}{WORN.map(([what, label]) => <div key={what}><dt>{label}</dt><dd>{credits[what]}</dd></div>)}</dl>
        <p>The designers are AI, and so is the program that makes it work. A person chose the parts. The names and numbers in it are made up, and what you do here is only for you.</p>
        <div><button className="go" disabled={isStarting} onClick={() => void start()}>Make your own version</button>{mixedOn && <a className="ghost" href={`/a/${mixedOn}`}>Keep mixing this one</a>}<a href="/" aria-label="Sevenquill, start"><Brand /></a></div>
      </section>
    </div>
  );
}

/** Hands the design to whoever builds it next. */
function Build({ app, link, madeId }: { app: MadeApp; link: string; madeId: string }) {
  const [isPacking, setPacking] = useState(false), [problem, setProblem] = useState('');
  const whole = useMemo(() => designBrief(app, { link, isWhole: true }), [app, link]);
  const prompt = starterPrompt(app, `${location.origin}/api/made/${madeId}/brief`);
  const { look } = app;
  const download = async () => {
    setPacking(true);
    setProblem('');
    try {
      const folder = app.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'app';
      const files = { 'DESIGN.md': designBrief(app, { link, hasPreview: true }), 'preview.html': await buildPreview(app), ...referenceFiles(app) };
      const address = URL.createObjectURL(new Blob([zip(Object.entries(files).map(([path, content]) => ({ path: `${folder}/${path}`, content })))], { type: 'application/zip' }));
      Object.assign(document.createElement('a'), { href: address, download: `${folder}-design.zip` }).click();
      setTimeout(() => URL.revokeObjectURL(address), 10_000);
    } catch {
      setProblem('The files couldn’t be packed. Check your connection and try again.');
    }
    setPacking(false);
  };
  return (
    <section className="made-build" aria-labelledby="build-title">
      <div className="build-say">
        <h2 id="build-title" tabIndex={-1}>Now build it for real</h2>
        <p>This is a working picture of {app.name}, not a product yet. Hand the design to Claude, or any other AI agent, and it can build the real one in whatever you use.</p>
        <div className="build-look" aria-hidden="true" style={lookStyle(look)}>
          <div>{(['paper', 'panel', 'ink', 'muted', 'line', 'main', 'second'] as const).map(name => <i key={name} style={{ background: look[name] }} />)}</div>
          <b>{look.display}</b><span>{look.text}</span>
        </div>
        <p className="build-has">The brief holds the colors, type, arrangement, the HTML and CSS of all {app.blueprint.parts.length} parts, what each one shows and does, and the program behind it. It also says what’s missing: accounts, saved data and real content.</p>
      </div>
      <ol>
        <li><h3>Your agent runs on this computer</h3><p>Paste this into it. It reads the whole brief from here while Sevenquill is running.</p><blockquote>{prompt}</blockquote><Copy words={prompt} className="go">Copy the prompt</Copy></li>
        <li><h3>Your agent works in a folder</h3><p>Download the brief and every part as files, with a preview that opens offline. Put the folder in your project and say “read DESIGN.md first”.</p><button className="go" disabled={isPacking} onClick={() => void download()}>{isPacking ? 'Packing…' : 'Download the files'}</button><p role="alert">{problem}</p></li>
        <li><h3>You’re in a chat</h3><p>Copy everything as one long message, and paste it in.</p><Copy words={whole} className="go">Copy the whole brief</Copy></li>
      </ol>
    </section>
  );
}

/** Copies, and says so where the reader is looking. */
function Copy({ words, className, children }: { words: string; className: string; children: ReactNode }) {
  const [said, setSaid] = useState(''), timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try { await navigator.clipboard.writeText(words); setSaid('Copied'); } catch { setSaid('Copying is blocked here'); }
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSaid(''), COPIED_MS);
  };
  return <button className={className} onClick={() => void copy()}>{said ? <span>{said}</span> : children}<span className="only-read" role="status">{said}</span></button>;
}
