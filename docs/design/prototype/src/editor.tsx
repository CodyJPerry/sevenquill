import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LIMIT, PEOPLE, SECTION, valueOf, type Geo, type Kind, type Op, type View, type Who } from './model';
import { SheetPage, nameOf, pig, type Pen } from './page';
import { Quill } from './quill';

export type Hand = { who: Who; field: string; text?: string };
export type NewOp = { kind: 'set'; block: Kind; key: string; value: string; label: string } | { kind: 'insert'; block: Kind; after: Kind; trail: Kind[]; props: Record<string, string>; label: string } | { kind: 'remove'; block: Kind; label: string } | { kind: 'move'; block: Kind; after: Kind; trail: Kind[]; label: string };

const PART: Record<string, string> = { 'hero.title': 'title', 'hero.body': 'intro', 'hero.cta': 'button', 'note.title': 'lantern heading', 'note.body': 'lantern note', 'memo.title': 'note heading', 'memo.body': 'note', 'stalls.title': 'stalls heading', 'stalls.a': 'first stall', 'stalls.ad': 'first stall’s line', 'stalls.b': 'second stall', 'stalls.bd': 'second stall’s line', 'stalls.c': 'third stall', 'stalls.cd': 'third stall’s line', 'quote.text': 'quote', 'quote.by': 'quote’s name', 'details.title': 'directions heading', 'details.when': 'hours', 'details.where': 'place', 'details.price': 'price' };
/** One writable line. Enter keeps it, Escape puts the old words back. */
function Line({ f, text, owner, by, busy, lock, commit }: { f: string; text: string; owner?: Op; by: string; busy?: Hand; lock: boolean; commit: (f: string, v: string) => void }) {
  const el = useRef<HTMLSpanElement>(null), was = useRef(text), show = busy?.text ?? text;
  useLayoutEffect(() => { const e = el.current!; if (document.activeElement !== e && e.textContent !== show) e.textContent = show; });
  const end = () => { const e = el.current!, v = e.textContent!.replace(/\s+/g, ' ').trim(); if (v && v !== was.current) commit(f, v); else e.textContent = text; };
  const id = `own-${f.replace('.', '-')}`;
  return <><span ref={el} data-f={f} className="line" {...(lock ? {} : { contentEditable: 'plaintext-only' as const, suppressContentEditableWarning: true, role: 'textbox', tabIndex: 0, spellCheck: false, 'aria-label': 'Edit this line', 'aria-describedby': id })}
    onFocus={() => { was.current = el.current!.textContent!; }} onBlur={end}
    onBeforeInput={e => { const add = (e as unknown as { data?: string }).data ?? '', pick = getSelection()?.toString().length ?? 0; if (add && el.current!.textContent!.length - pick + add.length > LIMIT(f)) e.preventDefault(); }}
    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); el.current!.blur(); } if (e.key === 'Escape') { e.stopPropagation(); el.current!.textContent = was.current; el.current!.blur(); } }} />
    <small className="by" id={id}>{by}</small></>;
}

export function Editor({ geo, view, ops, open, marks, lock, hands, act, top }: { geo: Geo; view: View; ops: Op[]; open: boolean; marks: boolean; lock: boolean; hands: Hand[]; act: (o: NewOp) => void; top: { current: number } }) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(0), [pick, setPick] = useState<Kind | null>(null), [tips, setTips] = useState<Partial<Record<Who, [number, number]>>>({});
  useLayoutEffect(() => { const e = box.current!, f = () => setW(e.offsetWidth); f(); const r = new ResizeObserver(f); r.observe(e); return () => r.disconnect(); }, []);
  const s = Math.min((w - (geo.narrow ? 24 : 80)) / geo.W, 1), H = view.order.reduce((n, b) => n + geo.H[b], 0), left = (w - geo.W * s) / 2;
  // Each quill rests where its writer last wrote.
  useEffect(() => {
    if (!open) return;
    const at = box.current!.getBoundingClientRect(), out: typeof tips = {};
    for (const h of hands) { const e = box.current!.querySelector(`[data-f="${h.field}"]`); if (!e || !e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') continue; const r = document.createRange(); r.selectNodeContents(e); const q = [...r.getClientRects()].at(-1); if (q) out[h.who] = [q.right - at.left, q.bottom - at.top + box.current!.scrollTop]; }
    setTips(out);
  }, [hands, view, w, open]);
  const credit = (f: string, owner?: Op) => { const under = ops.filter(o => o !== owner && ((o.kind === 'set' && `${o.block}.${o.key}` === f) || (o.kind === 'insert' && f.startsWith(o.block + '.')))).length + (owner && !/^(note|memo)/.test(f) ? 1 : 0); return owner ? `${owner.who === 'you' ? 'Your' : nameOf(owner.who) + '’s'} words${under ? `, over ${under} earlier version${under > 1 ? 's' : ''}` : ''}` : 'From the original page'; };
  const [line, setLine] = useState('');
  const pen: Pen = {
    marks, picked: open && !lock ? pick : null, pick: setPick,
    line: (f, text, owner) => <Line {...{ f, text, owner, lock }} busy={hands.find(h => h.field === f && h.text !== undefined)}
by={credit(f, owner)}
      commit={(q, value) => { const [block, key] = q.split('.') as [Kind, string]; act({ kind: 'set', block, key, value, label: `Changed the ${PART[q] ?? 'text'}` }); }} />,
  };
  const i = pick ? view.order.indexOf(pick) : -1, o = view.order, y = pick ? o.slice(0, i).reduce((n, b) => n + geo.H[b], 0) * s + 20 : 0;
  const trail = (k: number, not: Kind) => o.slice(0, k + 1).filter(b => b !== not).reverse();
  const name = pick ? SECTION[pick].toLowerCase() : '', night = valueOf('hero.scene', view.owner['hero.scene']) === 'night';
  return <><div ref={box} className={`editor ${geo.narrow ? 'narrow' : ''} ${open ? '' : 'shut'}`} inert={!open} onFocus={e => { const f = (e.target as HTMLElement).dataset.f; if (f) setLine(f); }} onScroll={e => { top.current = e.currentTarget.scrollTop; }}>
    <div className="desk" style={{ width: w || '100%', height: H * s + 110 }}>
      <div className="paper" style={{ width: geo.W, height: H, transform: `translate(${left}px,20px) scale(${s})` }}><SheetPage sheet="result" ops={ops} view={view} flat geo={geo} pen={pen} /></div>
      {hands.map(h => { const t = tips[h.who]; return t && <div key={h.who} className={`hand ${t[0] > w - 118 ? 'edge' : ''} ${h.text !== undefined ? 'busy' : ''}`} style={{ ...pig(h.who), transform: `translate(${Math.min(t[0], w - 36)}px,${t[1]}px)` }} aria-hidden="true"><Quill who={h.who} size={34} /><b>{PEOPLE[h.who].name}{h.who === 'claude' && ' AI'}</b></div>; })}
    </div>
  </div>
      {open && pick && i >= 0 && !lock && <div className="tools" role="toolbar" aria-label={`${SECTION[pick]} section`} onMouseDown={e => e.preventDefault()}>
        <p>{SECTION[pick]}{line.startsWith(pick + '.') && <span>{credit(line, view.owner[line])}</span>}</p>
        <div>{pick === 'hero' ? <button onClick={() => act({ kind: 'set', block: 'hero', key: 'scene', value: night ? 'day' : 'night', label: night ? 'Made it day' : 'Made it night' })}>{night ? 'Make it day' : 'Make it night'}</button> : <>
          <button aria-disabled={i < 2} onClick={() => i > 1 && act({ kind: 'move', block: pick, after: o[i - 2], trail: trail(i - 2, pick), label: `Moved the ${name} up` })}>Up</button>
          <button aria-disabled={i > o.length - 2} onClick={() => i < o.length - 1 && act({ kind: 'move', block: pick, after: o[i + 1], trail: trail(i + 1, pick), label: `Moved the ${name} down` })}>Down</button>
          <button onClick={() => { act({ kind: 'remove', block: pick, label: `Removed the ${name}` }); setPick(null); }}>Remove</button></>}
        {!ops.some(q => q.block === 'memo') && <button onClick={() => { act({ kind: 'insert', block: 'memo', after: pick, trail: trail(i, 'memo'), props: { title: 'A new note', body: 'Click here to write it.' }, label: 'Added a note' }); setPick('memo'); }}>Add a note</button>}</div>
      </div>}</>;
}

/** The finished page, small. Used beside the stack and before publishing. */
export function Mini({ view, ops, geo, width, label, text }: { text?: boolean; view: View; ops: Op[]; geo: Geo; width: number; label: string }) {
  const s = width / geo.W, H = view.order.reduce((n, b) => n + geo.H[b], 0);
  return <div className={`mini ${geo.narrow ? 'narrow' : ''}`} {...(text ? {} : { role: 'img', 'aria-label': label })} style={{ width, height: H * s }}><div inert={!text} style={{ width: geo.W, height: H, transform: `scale(${s})`, transformOrigin: '0 0' }}><SheetPage sheet="result" ops={ops} view={view} flat geo={geo} /></div></div>;
}
