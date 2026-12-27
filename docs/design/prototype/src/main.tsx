import { createRoot } from 'react-dom/client';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import '@fontsource/grenze/600.css'; import '@fontsource/grenze-gotisch/600.css';
import '@fontsource/alegreya-sans/400.css'; import '@fontsource/alegreya-sans/500.css'; import '@fontsource/alegreya-sans/700.css'; import '@fontsource/young-serif/400.css';
import './style.css';
import { GROUPS, NARROW, PEOPLE, WIDE, recorded, resolve, type Crowd, type Op, type Sheet, type Who } from './model';
import { Editor, Mini, type Hand, type NewOp } from './editor';
import { nameOf, pig, roleOf } from './page';
import { Mark, Quill, Seven } from './quill';
import { Stage, Switch } from './stage';

const flip = <T,>(s: Set<T>, v: T) => { const x = new Set(s); x.has(v) ? x.delete(v) : x.add(v); return x; };
const SEEN: Record<Crowd, number> = { 3: 6, 6: 11, 12: 18 };
const poss = (w: Who) => w === 'you' ? 'your' : `${nameOf(w)}’s`;
const fieldOf = (o: Op) => o.kind === 'set' ? `${o.block}.${o.key === 'scene' ? 'title' : o.key}` : `${o.block}.${o.block === 'quote' ? 'text' : 'title'}`;
const useMedia = (q: string) => { const [m, set] = useState(() => matchMedia(q).matches); useEffect(() => { const l = matchMedia(q), f = () => set(l.matches); l.addEventListener('change', f); return () => l.removeEventListener('change', f); }, [q]); return m; };
type Shot = { ops: Op[]; hide: Set<number> };

function App() {
  const [r, setR] = useState<{ n: Crowd; again: boolean; key: number }>({ n: 3, again: false, key: 0 });
  return <Room key={r.key} n={r.n} again={r.again} setN={n => setR({ n, again: true, key: r.key + 1 })} restart={() => setR({ n: 3, again: false, key: r.key + 1 })} />;
}

function Room({ n, setN, again, restart }: { n: Crowd; setN: (n: Crowd) => void; again: boolean; restart: () => void }) {
  const narrow = useMedia('(max-width:700px)'), geo = narrow ? NARROW : WIDE;
  const script = useMemo(() => recorded(n), [n]);
  const [ops, setOps] = useState<Op[]>(() => script.slice(0, SEEN[n]));
  const [intro, setIntro] = useState(!again), [apart, setApart] = useState(!again), [ready, setReady] = useState(again);
  const [front, setFront] = useState(2), [focus, setFocus] = useState(false), [older, setOlder] = useState(false);
  const [off, setOff] = useState<Set<Who>>(new Set()), [offOps, setOffOps] = useState<Set<number>>(new Set());
  const [turn, setTurn] = useState(() => innerWidth < 700 ? -20 : -32), [tilt, setTilt] = useState(56), top = useRef(0);
  const [calm, setCalm] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches), [said, setSaid] = useState('');
  const [marks, setMarks] = useState(true), [paused, setPaused] = useState(false), [offline, setOffline] = useState(false), [unsent, setUnsent] = useState(0);
  const [hands, setHands] = useState<Hand[]>([]), [past, setPast] = useState<number | null>(null), [play, setPlay] = useState(false);
  const [did, setDid] = useState({ wrote: false, pulled: false, switched: false, published: false });
  const [live, setLive] = useState<Shot>({ ops: [], hide: new Set() }), [visit, setVisit] = useState(false);
  const main = useRef<HTMLElement>(null), dlg = useRef<HTMLDialogElement>(null), nextId = useRef(1000);
  const typing = useRef<HTMLElement | null>(null);

  // Past six people, the five who wrote most recently and you keep a sheet each. Everyone else shares one, which opens in their place.
  const group = GROUPS[n];
  const [near, rest] = useMemo<[Who[], Who[]]>(() => {
    if (group.length <= 6) return [group, []];
    const last = (w: Who) => w === 'you' ? 1e9 : ops.findLastIndex(o => o.who === w), top6 = [...group].sort((a, b) => last(b) - last(a)).slice(0, 6);
    return [group.filter(w => top6.includes(w)), group.filter(w => !top6.includes(w))];
  }, [group, apart]);
  const sheets = useMemo<Sheet[]>(() => !rest.length ? ['base', ...near] : older ? ['base', ...rest, 'more'] : ['base', 'more', ...near], [near, rest, older]);
  const bundle = older ? near : rest;

  const shown = past === null ? ops : ops.slice(0, past);
  const view = useMemo(() => resolve(shown, o => !off.has(o.who) && !offOps.has(o.id)), [shown, off, offOps]);
  const liveView = useMemo(() => resolve(live.ops, o => !live.hide.has(o.id)), [live]);
  const say = (t: string) => setSaid(t);
  useEffect(() => { if (!said) return; const t = setTimeout(() => setSaid(''), 7000); return () => clearTimeout(t); }, [said]);

  // Recorded work arrives a line at a time, only while you are looking at the page.
  const waiting = script.filter(o => !ops.includes(o)), next = waiting[0], flowing = !intro && !apart && !paused && !offline && past === null && !!next;
  useEffect(() => {
    if (!flowing) return;
    const o = next, field = fieldOf(o), words = o.kind === 'set' && o.key !== 'scene' ? o.value : '';
    let k = 0, timer = 0;
    const mine = (h: Hand[], text?: string) => [...h.filter(q => q.who !== o.who), { who: o.who, field, text }];
    const done = () => { setOps(x => x.includes(o) ? x : [...x, o]); setHands(h => mine(h)); const over = opsRef.current.findLast(q => q.who === 'you' && q.kind === 'set' && o.kind === 'set' && q.block === o.block && q.key === o.key); if (over) say(`${nameOf(o.who)} changed a line you wrote. Yours is kept underneath, on your sheet.`); };
    const type = () => { if (document.activeElement?.getAttribute('data-f') === field) { timer = window.setTimeout(type, 600); return; } k += 2; setHands(h => mine(h, words.slice(0, k))); if (k < words.length) timer = window.setTimeout(type, 55); else timer = window.setTimeout(done, 300); };
    timer = window.setTimeout(() => { setHands(h => mine(h)); timer = window.setTimeout(words && !calm ? type : done, 700); }, 2600);
    return () => { clearTimeout(timer); setHands(h => h.map(q => ({ ...q, text: undefined }))); };
  }, [flowing, next, calm]);
  const opsRef = useRef(ops); opsRef.current = ops;

  useEffect(() => { if (apart) { setReady(false); return; } const t = setTimeout(() => setReady(true), calm ? 0 : 820); return () => clearTimeout(t); }, [apart, calm]);
  useEffect(() => { if (!play) return; if (past === null || past >= ops.length) { setPlay(false); setPast(null); say('That’s everything so far. You’re back to now.'); return; } const t = setTimeout(() => setPast(past + 1), 750); return () => clearTimeout(t); }, [play, past]);

  const act = (d: NewOp) => {
    const o = { ...d, who: 'you', id: nextId.current++ } as Op;
    const before = o.kind === 'set' ? view.owner[`${o.block}.${o.key}`] : undefined;
    setOps(x => [...x, o]); setDid(x => ({ ...x, wrote: true })); if (offline) setUnsent(u => u + 1);
    if (off.has('you')) setOff(flip(off, 'you' as Who));
    say(before && before.who !== 'you' ? `Your words show now. ${nameOf(before.who)}’s are kept underneath, on ${nameOf(before.who)}’s sheet.` : `${o.label}. It’s on your sheet.`);
  };
  const pull = () => { typing.current?.blur(); setPast(null); setPlay(false); setApart(true); setFocus(false); setOlder(false); setFront(Math.min(2, sheets.length - 1)); setDid(x => ({ ...x, pulled: true })); say('Pulled apart. One sheet per person.'); main.current?.focus({ preventScroll: true }); };
  const putBack = () => { setApart(false); setFocus(false); setIntro(false); say('Back together, with everyone you left switched on.'); main.current?.focus({ preventScroll: true }); };
  const start = () => { setIntro(false); setApart(false); setSaid(''); requestAnimationFrame(() => main.current?.focus({ preventScroll: true })); };
  const bring = (i: number) => {
    if (i < 0) { setFocus(false); say('Back in place.'); return; }
    if (sheets[i] === 'more') { setOlder(v => !v); setFocus(false); setFront(2); say(older ? 'Showing whoever wrote most recently.' : 'Showing the earlier writers. Everyone else is on one sheet.'); return; }
    setApart(true); setFront(i); setFocus(true); say(`${nameOf(sheets[i])} ${sheets[i] === 'you' ? 'are' : 'is'} in front.`.replace('You are', 'Your sheet is'));
  };
  const step = (i: number) => { const j = Math.max(0, Math.min(sheets.length - 1, i)); if (focus && sheets[j] === 'more') { if (j > 0 && j < sheets.length - 1) step(j + (i > front ? 1 : -1)); return; } setFront(j); say(`${nameOf(sheets[j])}, sheet ${j + 1} of ${sheets.length}.`); };
  const flipWho = (w: Who | 'more') => {
    const who = w === 'more' ? bundle : [w], hide = !who.every(q => off.has(q)), next = new Set(off); who.forEach(q => hide ? next.add(q) : next.delete(q));
    const after = resolve(ops, o => !next.has(o.who) && !offOps.has(o.id)), stuck = ops.filter(o => after.status.get(o.id)?.state === 'waiting');
    setOff(next); setDid(x => ({ ...x, switched: true }));
    const s = w === 'you' ? 'Your sheet is' : w === 'more' ? `${nameOf(w)} are` : `${nameOf(w)} is`;
    say(`${s} ${hide ? 'off the page, for you only. Nothing is deleted.' : 'back on the page.'}${hide && stuck.length ? ` ${nameOf(stuck[0].who)}’s “${stuck[0].label}” is now waiting for it.` : ''}`);
  };
  const person = (w: Who) => { let i = sheets.indexOf(w); if (i < 0) { const list: Sheet[] = older ? ['base', 'more', ...near] : ['base', ...rest, 'more']; i = list.indexOf(w); setOlder(!older); } if (apart && focus && i === front && sheets.includes(w)) return bring(-1); setApart(true); setIntro(false); setFront(i); setFocus(true); setDid(x => ({ ...x, pulled: true })); };

  const held = ops.filter(o => ['off', 'waiting'].includes(view.status.get(o.id)?.state ?? 'off')), covered = ops.filter(o => view.status.get(o.id)?.state === 'covered');
  const shot = (v: typeof view) => JSON.stringify([v.order, Object.entries(v.owner).map(([k, o]) => k + o.id).sort()]), same = did.published && shot(view) === shot(liveView);
  const why = (o: Op) => view.status.get(o.id)?.why ?? (off.has(o.who) ? `${o.who === 'you' ? 'Your' : poss(o.who)} sheet is switched off` : 'You switched this change off');
  const publish = () => { setLive({ ops, hide: new Set(held.map(o => o.id)) }); setDid(x => ({ ...x, published: true })); dlg.current?.close(); say('Published. The live page now matches what you see.'); };

  const keys = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key, s = sheets[front];
    if (k === 'Escape' && apart && !intro) { if (focus) bring(-1); else putBack(); return; }
    if (e.target !== main.current) return;
    const go: Record<string, () => void> = !apart ? { Enter: pull } : {
      ArrowLeft: () => focus ? step(front - 1) : setTurn(t => Math.max(-80, t - 12)), ArrowRight: () => focus ? step(front + 1) : setTurn(t => Math.min(80, t + 12)),
      ArrowUp: () => step(front + 1), ArrowDown: () => step(front - 1), Enter: () => intro ? start() : bring(focus ? -1 : front), ' ': () => s !== 'base' && flipWho(s) };
    if (go[k]) { e.preventDefault(); go[k](); }
  };

  const tip = past !== null ? `Looking back: change ${past} of ${ops.length}.` : apart ? (did.switched ? 'Drag to turn the stack. Tap a sheet to bring it forward.' : 'Drag to turn the stack. Try switching someone off.')
    : !did.wrote ? `${narrow ? 'Tap' : 'Click'} any line and change it.` : !did.pulled ? 'Now pull the page apart to see whose words are whose.' : !did.published ? 'Publish when the page looks right to you.' : 'Everything you do here stays in the draft until you publish.';
  const people = [...group].reverse();

  if (visit) return <Live {...{ geo, liveView, live, name: '' }} back={() => setVisit(false)} fresh={!did.published} />;
  return <div className={`app ${calm ? 'calm' : ''} ${intro ? 'intro' : ''} ${apart ? 'isapart' : ''}`}>
    <header>
      <h1><Mark size={narrow ? 42 : 52} />Sevenquill</h1>
      {!intro && <>
        {offline && <p className="net" role="status">You’re offline. {unsent ? `${unsent} change${unsent > 1 ? 's are' : ' is'} kept here until you’re back.` : 'You can keep writing.'}</p>}
        <button className="ghost" onClick={() => setVisit(true)}>{narrow ? 'Live page' : 'See the live page'}</button>
        <button className="go" onClick={() => { typing.current?.blur(); dlg.current?.showModal(); }}>Publish</button></>}
    </header>
    {intro && <div className="hello">
      <h2>Sam and Claude have written on this page. The blank sheet is yours.</h2>
      <p>Everyone’s work stays on its own sheet, so any of it can come off later. Try a switch.</p>
      <button className="go big" onClick={start}>Start writing</button>
      <small>Sam and Claude are recordings, so you can’t interrupt anyone. Claude is an AI agent.</small>
    </div>}
    <main ref={main} tabIndex={0} onKeyDown={keys} onFocus={e => { typing.current = e.target; }} aria-label={apart ? 'Pulled-apart page. Up and down arrows choose a sheet, Enter brings it forward, Space switches it, Escape goes back.' : 'Shared page. Tab to a line to edit it, or press Enter to pull the page apart.'}>
      <div className="well">
        <Stage {...{ bundle, geo, intro, sheets, ops: shown, view, off, apart, front, focus, calm, turn, tilt, setTurn, setTilt, bring, step }} scroll={top.current} flip={flipWho} />
        <Editor {...{ geo, view, ops: shown, marks, hands: past === null ? hands : [], act, top }} open={!apart && ready} lock={past !== null} />
      </div>
      {!intro && <div className="bar">
        <p role="status">{past !== null ? tip : said || tip}</p>
        {!apart && <div className="time">
          <button className="ghost" onClick={() => { if (play) { setPlay(false); return; } setPast(p => p === null || p >= ops.length ? 0 : p); setPlay(true); }}>{play ? 'Pause' : 'Replay'}</button>
          <div className="track"><i aria-hidden="true">{ops.map((o, i) => <b key={o.id} className={i < (past ?? ops.length) ? 'in' : ''} style={{ ...pig(o.who), left: `${(i + 1) / ops.length * 100}%` }} />)}</i>
            <input type="range" min={0} max={ops.length} value={past ?? ops.length} aria-label="History" aria-valuetext={past === null ? 'Now' : past ? `Change ${past} of ${ops.length}: ${nameOf(ops[past - 1].who)}, ${ops[past - 1].label}` : 'Before any changes'} onChange={e => { const v = +e.target.value; setPlay(false); setPast(v === ops.length ? null : v); }} /></div>
          {past !== null && <button className="ghost" onClick={() => { setPlay(false); setPast(null); }}>Back to now</button>}
        </div>}
        <div className="acts">
          {apart && !focus && <><button className="ghost" onClick={() => setTurn(t => Math.max(-80, t - 16))}>Turn left</button><button className="ghost" onClick={() => setTurn(t => Math.min(80, t + 16))}>Turn right</button></>}
          {focus && <><button className="ghost" aria-disabled={!front} onClick={() => step(front - 1)}>Previous</button><button className="ghost" aria-disabled={front === sheets.length - 1} onClick={() => step(front + 1)}>Next</button></>}
          {focus ? <button className="go" onClick={() => bring(-1)}>Return the sheet</button> : <button className="go" onClick={apart ? putBack : pull}>{apart ? 'Put it back together' : 'Pull it apart'}</button>}
        </div>
      </div>}
    </main>
    {!intro && <aside aria-label="People and their changes">
      {apart && <div className="now"><Mini {...{ view, ops: shown, geo }} width={narrow ? 84 : 128} label="The finished page as you have it now" /><p><b>The page now</b>{held.length ? `${held.length} change${held.length > 1 ? 's' : ''} held back.` : 'Everything is showing.'}</p></div>}
      {[...people, 'base' as const].map(s => {
        const i = sheets.indexOf(s), open = apart && i === front, mine = shown.filter(o => o.who === s), on = s === 'base' || !off.has(s);
        return <section key={s} className={`who ${open ? 'open' : ''} ${on ? '' : 'isoff'}`} style={pig(s)}>
          <div className="row">
            <button className="nm" aria-expanded={open} onClick={() => s === 'base' ? bring(0) : person(s)}><Quill who={s} size={34} /><span><b>{nameOf(s)}</b><small>{roleOf(s)}{s !== 'base' && !open ? ` · ${summary(mine, view.status)}` : ''}</small></span></button>
            {s !== 'base' && <Switch who={s} on={on} label={`Show ${poss(s)} sheet`} set={() => flipWho(s)} />}
          </div>
          {open && (mine.length ? <ul>{mine.map(o => { const st = view.status.get(o.id)!;
            return <li key={o.id} className={st.state}><span>{o.label}{st.why && <small>{st.why}</small>}</span><Switch who={o.who} on={!offOps.has(o.id)} label={`Show change: ${o.label}`} set={() => { setOffOps(x => flip(x, o.id)); setDid(x => ({ ...x, switched: true })); }} /></li>; })}</ul>
            : <p className="none">{s === 'base' ? 'Everything else sits on top of this sheet, so it can’t be switched off.' : s === 'you' ? 'Nothing here yet. Put the page back together and click any line.' : 'Nothing at this point in the history.'}</p>)}
        </section>; })}
      <p className="mine">Switches change your view only. Nobody else’s page moves.</p>
      <div className="opts">
        {!apart && <label><input type="checkbox" checked={marks} onChange={() => setMarks(m => !m)} />Underline who wrote what</label>}
        {!apart && next && <button onClick={() => setPaused(p => !p)}>{paused ? 'Let the recordings carry on' : 'Pause the recordings'}</button>}
        <label><input type="checkbox" checked={calm} onChange={() => setCalm(c => !c)} />Reduce motion</label>
      </div>
      <div className="lab" role="group" aria-label="Prototype controls"><p>For trying the prototype</p>
        <div className="seg">{([3, 6, 12] as const).map(k => <button key={k} aria-pressed={n === k} onClick={() => setN(k)}>{k} people</button>)}</div>
        <button onClick={() => { setOffline(o => !o); if (offline) { say(unsent ? `Back online. ${unsent} change${unsent > 1 ? 's' : ''} sent.` : 'Back online.'); setUnsent(0); } }}>{offline ? 'Go back online' : 'Lose the connection'}</button>
        <button onClick={restart}>Start from the first visit</button><a href="#logo">See the logo</a></div>
    </aside>}
    <dialog ref={dlg} aria-labelledby="pt" className="pub">
      <Mini {...{ view, ops, geo }} width={narrow ? 104 : 236} label="The page that will go live" />
      <div><h2 id="pt">{same ? 'The live page already matches' : 'Publish what you see?'}</h2>
        <p>{same ? 'Change something, or switch someone on or off, to publish again.' : 'This changes the live page for everyone who visits it. The draft keeps every sheet.'}</p>
        {held.length > 0 && <><h3>Staying in the draft</h3><ul>{held.map(o => <li key={o.id} style={pig(o.who)}><Quill who={o.who} size={24} /><span>{o.label}<small>{why(o)}</small></span></li>)}</ul></>}
        {!held.length && !same && <p>Nothing is held back.</p>}
        {covered.length > 0 && !same && <p className="cov">{covered.length} earlier version{covered.length > 1 ? 's stay' : ' stays'} underneath newer ones.</p>}
        {offline && <p className="net">You’re offline. Publishing needs a connection.</p>}
        <div className="acts">{!same && <button className="go" aria-disabled={offline} onClick={() => !offline && publish()}>Publish to everyone</button>}<button className="ghost" onClick={() => dlg.current?.close()}>{same ? 'Close' : 'Keep working'}</button></div></div>
    </dialog>
  </div>;
}

function Live({ geo, liveView, live, back, fresh }: { geo: typeof WIDE; liveView: ReturnType<typeof resolve>; live: Shot; back: () => void; fresh: boolean; name: string }) {
  const [w, setW] = useState(innerWidth); useEffect(() => { const f = () => setW(innerWidth); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  const b = useRef<HTMLButtonElement>(null); useEffect(() => b.current?.focus(), []);
  return <div className="live"><div className="livebar"><p>{fresh ? 'The live page. Nothing from the draft has been published yet.' : 'The live page, as visitors see it.'}</p><button ref={b} className="go" onClick={back}>Back to the draft</button></div>
    <Mini view={liveView} ops={live.ops} geo={geo} width={Math.min(w - (geo.narrow ? 0 : 40), 1040)} label="The published page" text /></div>;
}
function summary(mine: Op[], st: Map<number, { state: string }>) {
  if (!mine.length) return 'no changes yet';
  const c = (k: string) => mine.filter(o => st.get(o.id)?.state === k).length;
  if (c('off') === mine.length) return 'off';
  return [`${mine.length} change${mine.length > 1 ? 's' : ''}`, c('covered') && `${c('covered')} covered`, c('waiting') && `${c('waiting')} waiting`].filter(Boolean).join(', ');
}

function Logo() {
  const paper = { background: 'var(--vellum)', color: 'var(--ink)', '--on': 'var(--vellum)' } as CSSProperties;
  return <div className="logos"><p><a href="#">Back to the prototype</a></p><h2>Logo</h2>
    <div className="plate"><Mark size={340} /><b>Sevenquill</b></div>
    <div className="pair"><div className="plate"><h3>Full mark</h3><div className="sizes"><Mark size={120} /><Mark size={64} /><Mark size={40} /></div><p>Seven quills in one hand: six people and the original page. Used from 40 pixels up.</p></div>
      <div className="plate"><h3>Small mark</h3><div className="sizes"><Seven size={96} /><Seven size={48} /><Seven size={32} /><Seven size={16} /></div><p>One quill that draws a 7. Used for the browser tab and anywhere smaller.</p></div></div>
    <div className="pair"><div className="plate" style={paper}><div className="sizes"><Mark size={150} mono /><Seven size={72} /></div><p>One color, on light.</p></div><div className="plate"><div className="sizes"><Mark size={150} mono /><Seven size={72} /></div><p>One color, on dark.</p></div></div>
  </div>;
}
function Root() { const [h, set] = useState(location.hash); useEffect(() => { const f = () => set(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []); return h === '#logo' ? <Logo /> : <App />; }
createRoot(document.getElementById('root')!).render(<Root />);
