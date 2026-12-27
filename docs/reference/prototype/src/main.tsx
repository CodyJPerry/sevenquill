import { createRoot } from 'react-dom/client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { render, NAMES, type Block, type Draft, type Op, type View, type Who } from './model';

const PEOPLE: Who[] = ['you', 'sam', 'claude'];
const ROLE: Record<Who, string> = { you: 'Your own edits', sam: 'Simulated teammate', claude: 'Simulated AI agent' };
const LABEL: Record<Block['type'], string> = { hero: 'Header', note: 'Note', stalls: 'Stalls', details: 'Details', quote: 'Quote' };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

type Step = Draft & { needs?: string };
const NOTE: Block = { id: 'lantern', type: 'note', props: { title: 'Bring a lantern', body: 'We switch off the street lights at six.' } };
const SCRIPT: Record<'sam' | 'claude', Step[]> = {
  sam: [
    { who: 'sam', kind: 'set', block: 'hero', key: 'title', value: 'The Ember Fair', label: 'Renamed the event' },
    { who: 'sam', kind: 'set', block: 'hero', key: 'scene', value: 'night', label: 'Changed the scene to night' },
    { who: 'sam', kind: 'insert', block: 'lantern', after: 'hero', data: NOTE, label: 'Added a lantern note' },
    { who: 'sam', kind: 'set', block: 'details', key: 'when', value: 'Saturday, dusk until midnight', label: 'Changed the hours' },
  ],
  claude: [
    { who: 'claude', kind: 'set', block: 'hero', key: 'body', value: 'Forty makers, one square, and a fire at every stall.', label: 'Rewrote the intro' },
    { who: 'claude', kind: 'set', block: 'lantern', key: 'title', value: 'Bring a lantern, leave with a light', label: 'Reworded Sam’s note', needs: 'lantern' },
    { who: 'claude', kind: 'set', block: 'hero', key: 'title', value: 'One night, forty fires', label: 'Changed the title again' },
    { who: 'claude', kind: 'set', block: 'stalls', key: 'bd', value: 'Beeswax, poured while you wait.', label: 'Rewrote the candle stall' },
    { who: 'claude', kind: 'remove', block: 'quote', label: 'Removed the visitor quote' },
  ],
};

function Text({ view, id, k, as: Tag = 'p', cls, edit, typing, sheet, marks }: any) {
  const ref = useRef<HTMLElement>(null), before = useRef('');
  const f = `${id}.${k}`, live = typing[f];
  const value: string = live ? live.text : view.blocks[id].props[k];
  const who: Who | undefined = live ? live.who : view.owner[f];
  useLayoutEffect(() => { const el = ref.current!; if (document.activeElement !== el && el.textContent !== value) el.textContent = value; });
  const hidden = sheet && (who ?? 'base') !== sheet;
  return <Tag ref={ref} data-f={f} className={`tx ${cls ?? ''} ${who && marks ? 'mk' : ''} ${hidden ? 'gone' : ''}`} style={who ? { '--c': `var(--${who})` } : undefined}
    {...(edit ? {
      contentEditable: 'plaintext-only', suppressContentEditableWarning: true, role: 'textbox', 'aria-label': `Edit text: ${value}`, tabIndex: 0, spellCheck: false,
      onFocus: () => { before.current = ref.current!.textContent!; },
      onKeyDown: (e: any) => { if (e.key === 'Enter') { e.preventDefault(); ref.current!.blur(); } if (e.key === 'Escape') { ref.current!.textContent = before.current; ref.current!.blur(); } },
      onBlur: () => {
        const t = ref.current!.textContent!.trim();
        if (t && t !== before.current) edit({ who: 'you', kind: 'set', block: id, key: k, value: t, label: `Changed “${t.length > 26 ? t.slice(0, 25) + '…' : t}”` });
        else ref.current!.textContent = value;
      },
    } : {})} />;
}

function Scene() {
  return <svg className="scene" viewBox="0 0 800 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <circle className="orb" cx="655" cy="92" r="34" />
    <path className="far" d="M0 290 L90 215 L170 262 L280 170 L390 262 L470 205 L590 282 L690 200 L800 270 V420 H0Z" />
    <path className="town" d="M0 340V300h40v-26l22-22 22 22v32h46v-46h16v-26l10-20 10 20v26h16v40h60v-22l26-24 26 24v32h70v-46h34v-40l14-34 14 34v40h34v52h70v-30l24-22 24 22v26h50v-42h30v-24l12-20 12 20v24h26v40h50v-20l26-20 26 20v40H800V420H0Z" />
    <g className="tents"><path d="M40 392l54-54 54 54v28H40zM232 392l54-54 54 54v28H232zM440 392l54-54 54 54v28H440zM640 392l54-54 54 54v28H640z" /></g>
    <g className="glow"><path d="M82 420v-26l12-14 12 14v26zM274 420v-26l12-14 12 14v26zM482 420v-26l12-14 12 14v26zM682 420v-26l12-14 12 14v26z" /></g>
    <path className="string" d="M0 300Q200 372 400 312T800 318" />
    <g className="glow">{[40, 110, 185, 262, 340, 418, 500, 580, 660, 740].map((x, i) => <circle key={x} cx={x} cy={[317, 334, 341, 336, 325, 310, 303, 303, 308, 313][i]} r="5.5" />)}</g>
  </svg>;
}

function Page({ view, typing, sheet, edit, marks, sel, setSel }: { view: View; typing: any; sheet?: Who | 'base'; edit?: (d: Draft) => void; marks?: boolean; sel?: string | null; setSel?: (s: string | null) => void }) {
  return <div className="page">{view.order.map((id, i) => {
    const b = view.blocks[id], T = (k: string, as: string, cls?: string) => <Text {...{ view, id, k, as, cls, edit, typing, sheet, marks }} />;
    const placed = view.owner[id], sceneBy = view.owner[`${id}.scene`];
    const skin = b.type === 'hero' ? sceneBy ?? 'base' : placed && b.type === 'note' ? placed : 'base';
    const bare = sheet && skin !== sheet;
    return <section key={id} data-b={id} className={`bl ${b.type} ${b.props.scene ?? ''} ${bare ? 'bare' : ''} ${placed && marks ? 'placed' : ''} ${sel === id ? 'sel' : ''}`} style={placed ? { '--c': `var(--${placed})` } as CSSProperties : undefined}
      onClick={() => setSel?.(id)} onFocus={() => setSel?.(id)}>
      {b.type === 'hero' && <><Scene /><div className="htx">{T('title', 'h1')}{T('body', 'p')}{T('cta', 'span', 'cta')}</div></>}
      {b.type === 'note' && <>{T('title', 'h2')}{T('body', 'p')}</>}
      {b.type === 'stalls' && <>{T('title', 'h2')}<div className="three">{['a', 'b', 'c'].map(k => <div key={k}>{T(k, 'h3')}{T(k + 'd', 'p')}</div>)}</div></>}
      {b.type === 'quote' && <>{T('text', 'blockquote')}{T('by', 'p', 'by')}</>}
      {b.type === 'details' && <>{T('title', 'h2')}<div className="three">{T('when', 'p')}{T('where', 'p')}{T('price', 'p')}</div></>}
      {placed && marks && <span className="tag">{b.type === 'note' ? 'Added' : 'Moved'} by {placed === 'you' ? 'you' : NAMES[placed]}</span>}
      {edit && sel === id && <Tools {...{ view, id, i, edit, setSel }} />}
    </section>;
  })}</div>;
}

let noteN = 0;
function Tools({ view, id, i, edit, setSel }: any) {
  const b: Block = view.blocks[id], name = LABEL[b.type as Block['type']].toLowerCase(), o: string[] = view.order;
  const go = (d: any) => (e: any) => { e.stopPropagation(); edit({ who: 'you', block: id, ...d }); };
  return <div className="tools" role="toolbar" aria-label={`${name} section`} onMouseDown={e => e.preventDefault()}>
    {b.type === 'hero' ? <button onClick={go({ kind: 'set', key: 'scene', value: b.props.scene === 'night' ? 'day' : 'night', label: `Changed the scene to ${b.props.scene === 'night' ? 'day' : 'night'}` })}>{b.props.scene === 'night' ? 'Make it day' : 'Make it night'}</button> : <>
      <button disabled={i < 2} onClick={go({ kind: 'move', after: o[i - 2], label: `Moved the ${name} up` })}>Move up</button>
      <button disabled={i >= o.length - 1} onClick={go({ kind: 'move', after: o[i + 1], label: `Moved the ${name} down` })}>Move down</button></>}
    <button onClick={e => { const n = 'note' + ++noteN; go({ kind: 'insert', block: n, after: id, data: { id: n, type: 'note', props: { title: 'New note', body: 'Click to write something.' } }, label: 'Added a note' })(e); setSel(n); }}>Add note below</button>
    {b.type !== 'hero' && <button onClick={e => { go({ kind: 'remove', label: `Removed the ${name}` })(e); setSel(null); }}>Remove</button>}
  </div>;
}

function Switch({ on, set, label, who }: { on: boolean; set: () => void; label: string; who: Who }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="sw" style={{ '--c': `var(--${who})` } as CSSProperties} onClick={set}><i /></button>;
}

function App() {
  const [run, setRun] = useState(0);
  return <Editor key={run} restart={() => setRun(r => r + 1)} />;
}

function Editor({ restart }: { restart: () => void }) {
  const [ops, setOps] = useState<Op[]>([]);
  const [layerOff, setLayerOff] = useState<Set<Who>>(new Set());
  const [off, setOff] = useState<Set<number>>(new Set());
  const [hist, setHist] = useState<number | null>(null);
  const [replay, setReplay] = useState(false);
  const [mode, setMode] = useState<'edit' | 'layers' | 'live'>('edit');
  const [live, setLive] = useState<Set<number>>(new Set());
  const [confirm, setConfirm] = useState(false);
  const [said, setSaid] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [marks, setMarks] = useState(true);
  const [typing, setTyping] = useState<Record<string, { who: Who; text: string }>>({});
  const [cur, setCur] = useState<Partial<Record<Who, { x: number; y: number }>>>({});
  const [done, setDone] = useState(0);
  const next = useRef(1), wrap = useRef<HTMLDivElement>(null), opsRef = useRef(ops);
  opsRef.current = ops;
  const add = useCallback((d: Draft) => { const op = { ...d, id: next.current++ } as Op; setOps(o => [...o, op]); }, []);

  const n = hist ?? ops.length;
  const shown = useCallback((o: Op) => !layerOff.has(o.who) && !off.has(o.id), [layerOff, off]);
  const view = useMemo(() => render(ops.slice(0, n), shown), [ops, n, shown]);
  const liveView = useMemo(() => render(ops, o => live.has(o.id)), [ops, live]);
  const viewRef = useRef(view); viewRef.current = view;
  const activeTyping = useMemo(() => hist !== null ? {} : Object.fromEntries(Object.entries(typing).filter(([, t]) => !layerOff.has(t.who))), [typing, layerOff, hist]);

  // The two simulated collaborators. Each works through its own list; nothing here talks to a server.
  useEffect(() => {
    let stop = false; const timers = new Set<any>();
    const wait = (ms: number) => new Promise<void>(r => { const t = setTimeout(() => { timers.delete(t); r(); }, ms); timers.add(t); });
    const point = (who: Who, sel: string, end = false) => {
      const host = wrap.current?.querySelector('.canvas'), el = host?.querySelector(sel);
      if (!host || !el) return;
      const a = host.getBoundingClientRect(), r = el.getBoundingClientRect();
      setCur(c => ({ ...c, [who]: { x: Math.min(r.left - a.left + (end ? r.width * .5 : Math.min(60, r.width * .4)), a.width - 70), y: r.top - a.top + (end ? r.height - 6 : r.height * .7) } }));
    };
    const actor = async (who: 'sam' | 'claude', delay: number) => {
      await wait(delay);
      for (const { needs, ...d } of SCRIPT[who]) {
        while (!stop && needs && !opsRef.current.some(o => o.kind === 'insert' && o.block === needs)) await wait(200);
        if (stop) return;
        const f = d.kind === 'set' && d.key !== 'scene' ? `${d.block}.${d.key}` : null;
        point(who, f ? `[data-f="${f}"]` : `[data-b="${d.kind === 'insert' ? d.after : d.block}"]`, d.kind === 'insert');
        await wait(1000);
        if (f && !calm && d.kind === 'set' && viewRef.current.blocks[d.block]) {
          for (let i = 1; i <= d.value.length && !stop; i++) { setTyping(t => ({ ...t, [f]: { who, text: d.value.slice(0, i) } })); await wait(34); }
          if (stop) return;
          setTyping(t => { const { [f]: _, ...r } = t; return r; });
        }
        if (stop) return;
        add(d as Draft);
        await wait(who === 'sam' ? 1100 : 1500);
      }
      setCur(c => { const { [who]: _, ...r } = c; return r; });
      setDone(x => x + 1);
    };
    actor('sam', 900); actor('claude', 2200);
    return () => { stop = true; timers.forEach(clearTimeout); };
  }, [add]);

  useEffect(() => {
    if (!replay) return;
    if (hist === null || hist >= ops.length) { setReplay(false); setHist(null); return; }
    const t = setTimeout(() => setHist(hist + 1), 650); return () => clearTimeout(t);
  }, [replay, hist, ops.length]);

  const flip = <T,>(s: Set<T>, v: T) => { const x = new Set(s); x.has(v) ? x.delete(v) : x.add(v); return x; };
  const editing = mode === 'edit' && hist === null;
  const now = useMemo(() => render(ops, shown), [ops, shown]);
  const going = ops.filter(o => shown(o) && !now.waiting.has(o.id)), held = ops.filter(o => !going.includes(o));
  const pending = going.length !== live.size || going.some(o => !live.has(o.id));
  const by = (l: Op[]) => PEOPLE.map(w => [w, l.filter(o => o.who === w).length] as const).filter(x => x[1]).map(([w, c]) => `${c} from ${w === 'you' ? 'you' : NAMES[w]}`).join(', ');
  const cleared = <T,>(f: (x: T) => void) => (x: T) => { setSaid(''); f(x); };

  const hint = said || (mode === 'live' ? 'This is what visitors see. It only changes when you publish.'
    : hist !== null ? `Looking back: ${n} of ${ops.length} changes.`
    : mode === 'layers' ? 'Each sheet holds one person’s work. Switch one off to take it out.'
    : layerOff.has('claude') ? 'Claude’s edits are off the page, not deleted. Switch them back on any time.'
    : done === 2 ? 'Sam and Claude are finished. Switch Claude off to see the page without its edits.'
    : 'Sam and Claude are editing. Click any text on the page to join in.');

  const go = (m: typeof mode) => { setSaid(''); setConfirm(false); setSel(null); setMode(m); };
  const find = (o: Op) => {
    if (mode !== 'edit') go('edit');
    requestAnimationFrame(() => {
      const el = wrap.current?.querySelector(o.kind === 'set' && o.key !== 'scene' ? `[data-f="${o.block}.${o.key}"]` : `[data-b="${o.block}"]`);
      el?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
      el?.animate?.([{ outline: `3px solid ${getComputedStyle(document.documentElement).getPropertyValue('--' + o.who)}`, outlineOffset: '4px' }, { outline: '3px solid transparent', outlineOffset: '10px' }], 1300);
    });
  };

  return <div className="app" ref={wrap}>
    <header>
      <strong className="brand">Sevenquill</strong>
      <div className="modes" role="group" aria-label="View">
        {([['edit', 'Page'], ['layers', 'Layers'], ['live', 'Live site']] as const).map(([m, t]) => <button key={m} aria-pressed={mode === m} onClick={() => go(m)}>{t}</button>)}
      </div>
      <div className="pub">
        <button className="ghost" onClick={restart}>Start over</button>
        <button className="go" disabled={!pending || hist !== null} aria-expanded={confirm} onClick={() => setConfirm(c => !c)}>Publish what’s showing</button>
        {confirm && <div className="pop" role="dialog" aria-label="Publish" onKeyDown={e => e.key === 'Escape' && setConfirm(false)}>
          <p><b>Going live:</b> {going.length ? by(going) : 'the original page'}</p>
          {held.length > 0 && <p><b>Staying in draft:</b> {by(held)}</p>}
          {now.waiting.size > 0 && <p className="warn">{[...now.waiting].map(([id, w]) => { const o = ops.find(o => o.id === id)!; return <span key={id}>“{o.label}” {w.needs ? `needs ${w.needs.who === 'you' ? 'your' : NAMES[w.needs.who] + '’s'} change “${w.needs.label}”, so it stays behind too.` : 'touches a section that was removed.'} </span>; })}</p>}
          <div><button autoFocus className="go" onClick={() => { setLive(new Set(going.map(o => o.id))); go('live'); setSaid('Published. Everything you held back is still in the draft.'); }}>Publish</button><button className="ghost" onClick={() => setConfirm(false)}>Cancel</button></div>
        </div>}
      </div>
    </header>

    <p className="hint" role="status">{hint}{done === 2 && mode === 'edit' && hist === null && !layerOff.size && !said && <button className="link" onClick={() => setLayerOff(new Set(['claude']))}>Switch Claude off</button>}</p>

    <main className={mode}>
      {mode === 'layers' ? <Stack view={view} off={layerOff} typing={activeTyping} /> :
        <div className="canvas">
          <Page view={mode === 'live' ? liveView : view} typing={mode === 'live' ? {} : activeTyping} edit={editing ? cleared(add) : undefined} marks={mode === 'edit' && marks} sel={editing ? sel : null} setSel={editing ? setSel : undefined} />
          {editing && (['sam', 'claude'] as const).map(w => cur[w] && !layerOff.has(w) && <span key={w} className="cur" aria-hidden="true" style={{ '--c': `var(--${w})`, transform: `translate(${cur[w]!.x}px,${cur[w]!.y}px)` } as CSSProperties}><svg width="18" height="20" viewBox="0 0 18 20"><path d="M1 1l15 8-7 2-3 7z" /></svg>{NAMES[w]}</span>)}
        </div>}
    </main>

    <aside aria-label="Layers">
      {PEOPLE.map(w => {
        const mine = ops.filter(o => o.who === w), on = !layerOff.has(w);
        return <section key={w} className={`layer ${on ? '' : 'isoff'}`} style={{ '--c': `var(--${w})` } as CSSProperties}>
          <div className="lh"><div><h2>{NAMES[w]}</h2><small>{ROLE[w]}</small></div><Switch who={w} on={on} label={`Show ${w === 'you' ? 'your' : NAMES[w] + '’s'} changes`} set={() => { setSaid(''); setLayerOff(s => flip(s, w)); }} /></div>
          {mine.length ? <ul>{mine.map(o => {
            const wt = now.waiting.get(o.id), cv = now.covered.get(o.id), vis = on && !off.has(o.id), later = ops.indexOf(o) >= n;
            return <li key={o.id} className={`${vis && !later ? '' : 'dim'}`}>
              <button className="op" onClick={() => find(o)}>{o.label}
                {vis && wt ? <small>{wt.needs ? `Waiting for ${wt.needs.who === 'you' ? 'your' : NAMES[wt.needs.who] + '’s'} “${wt.needs.label}”` : 'That section was removed'}</small> : vis && cv ? <small>Covered by {cv === 'you' ? 'your' : cv === w ? 'a' : NAMES[cv] + '’s'} later change</small> : live.has(o.id) ? <small>Live</small> : null}
              </button>
              <Switch who={w} on={!off.has(o.id)} label={`Show change: ${o.label}`} set={() => { setSaid(''); setOff(s => flip(s, o.id)); }} />
            </li>;
          })}</ul> : <p className="none">{w === 'you' ? 'Click text on the page and type. Your changes collect here.' : 'About to start.'}</p>}
        </section>;
      })}
      <label className="chk"><input type="checkbox" checked={marks} onChange={e => setMarks(e.target.checked)} />Underline who changed what</label>
    </aside>

    <footer>
      <div className="chips" role="group" aria-label="Show changes from">{PEOPLE.map(w => <button key={w} aria-pressed={!layerOff.has(w)} style={{ '--c': `var(--${w})` } as CSSProperties} onClick={() => { setSaid(''); setLayerOff(s => flip(s, w)); }}>{NAMES[w]}</button>)}</div>
      <button className="ghost" disabled={ops.length < 2 || mode === 'live'} onClick={() => { if (replay) { setReplay(false); return; } setSel(null); setSaid(''); setHist(0); setReplay(true); }}>{replay ? 'Pause' : 'Replay'}</button>
      <div className="track">
        <input type="range" min={0} max={Math.max(ops.length, 1)} value={ops.length ? n : 1} disabled={!ops.length || mode === 'live'} aria-label="Page history" aria-valuetext={`${n} of ${ops.length} changes`}
          onChange={e => { const v = +e.target.value; setReplay(false); setSel(null); setSaid(''); setHist(v >= ops.length ? null : v); }} />
        <div className="ticks" aria-hidden="true">{ops.map((o, i) => <i key={o.id} style={{ left: `${(i + 1) / ops.length * 100}%`, background: `var(--${o.who})`, opacity: i < n && shown(o) ? 1 : .3 }} />)}</div>
      </div>
      <button className="ghost now" disabled={hist === null} onClick={() => { setReplay(false); setHist(null); }}>Back to now</button>
    </footer>
  </div>;
}

function Stack({ view, off, typing }: { view: View; off: Set<Who>; typing: any }) {
  const box = useRef<HTMLDivElement>(null), [fitTo, setFit] = useState({ s: .5, x: 0, y: 0 });
  useLayoutEffect(() => {
    // Project the corners of the pile so the whole stack fits and sits centred at any size.
    const el = box.current!, Z = 32 * Math.PI / 180, X = 54 * Math.PI / 180;
    const fit = () => {
      const h = (el.querySelector('.page') as HTMLElement).offsetHeight, xs: number[] = [], ys: number[] = [];
      for (const x of [0, 860]) for (const y of [0, h + 46]) for (const z of [0, 450]) { xs.push(x * Math.cos(Z) + y * Math.sin(Z)); ys.push((-x * Math.sin(Z) + y * Math.cos(Z)) * Math.cos(X) - z * Math.sin(X)); }
      const l = Math.min(...xs), t = Math.min(...ys), w = Math.max(...xs) - l, d = Math.max(...ys) - t;
      const s = Math.min((el.clientWidth - 28) / w, (el.clientHeight - 24) / d);
      setFit({ s, x: (el.clientWidth - w * s) / 2 - l * s, y: (el.clientHeight - d * s) / 2 - t * s });
    };
    fit(); const r = new ResizeObserver(fit); r.observe(el); return () => r.disconnect();
  }, [view]);
  const sheets: (Who | 'base')[] = ['base', 'sam', 'claude', 'you'];
  return <div className="stack" ref={box}><div className="pile" style={{ transform: `translate(${fitTo.x}px,${fitTo.y}px) scale(${fitTo.s}) rotateX(54deg) rotateZ(-32deg)` }}>
    {sheets.map((s, i) => <div key={s} className={`sheet ${s} ${s !== 'base' && off.has(s) ? 'out' : ''}`} style={{ '--i': i, '--c': s === 'base' ? '#8d9a97' : `var(--${s})` } as CSSProperties}>
      <Page view={view} typing={typing} sheet={s} />
      <b className="sl">{s === 'base' ? 'Original' : NAMES[s]}</b>
    </div>)}
  </div></div>;
}

createRoot(document.getElementById('root')!).render(<App />);
