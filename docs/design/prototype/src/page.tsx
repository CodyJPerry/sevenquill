import { memo, type CSSProperties, type ReactNode } from 'react';
import { PEOPLE, SECTION, valueOf, type Geo, type Kind, type Op, type Sheet, type View, type Who } from './model';

const Scene = () => <svg className="scene" viewBox="0 0 860 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <circle className="orb" cx="786" cy="64" r="32" />
  <path className="far" d="M0 270 L95 195 L180 242 L300 150 L420 242 L505 185 L635 262 L740 180 L860 250 V400 H0Z" />
  <path className="town" d="M0 320V280h42v-26l24-22 24 22v32h50v-46h17v-26l11-20 11 20v26h17v40h65v-22l28-24 28 24v32h75v-46h36v-40l16-36 16 36v40h36v52h76v-30l26-22 26 22v26h54v-42h32v-24l13-20 13 20v24h28v40h54v-20l28-20 28 20v40H860V400H0Z" />
  <path className="tents" d="M40 372l58-56 58 56v28H40zM250 372l58-56 58 56v28H250zM474 372l58-56 58 56v28H474zM688 372l58-56 58 56v28H688z" />
  <path className="glow" d="M85 400v-26l13-15 13 15v26zM295 400v-26l13-15 13 15v26zM519 400v-26l13-15 13 15v26zM733 400v-26l13-15 13 15v26z" />
  <path className="string" d="M0 280Q215 352 430 292T860 298" />
  {[43, 118, 199, 282, 366, 449, 538, 624, 710, 796].map((x, i) => <circle key={x} className="glow" cx={x} cy={[297, 314, 321, 316, 305, 290, 283, 283, 288, 293][i]} r="6" />)}
</svg>;

const FIELDS: Record<Kind, string[]> = { hero: ['title', 'body', 'cta'], note: ['title', 'body'], memo: ['title', 'body'], stalls: ['title', 'a', 'ad', 'b', 'bd', 'c', 'cd'], quote: ['text', 'by'], details: ['title', 'when', 'where', 'price'] };

/**
 * One sheet of the page. Laid flat, only the pieces that really show are drawn, so all sheets together look like the finished page.
 * Pulled apart, a sheet also shows its covered and waiting pieces, so nobody's work vanishes without a reason.
 */
/** Given to the finished page only, to make its lines writable. */
export type Pen = { line: (f: string, text: string, owner?: Op) => ReactNode; pick: (b: Kind) => void; picked: Kind | null; marks: boolean };
export const SheetPage = memo(function SheetPage({ sheet, ops, view, flat, geo, pen, bundle }: { bundle?: Who[]; sheet: Sheet | 'result'; ops: Op[]; view: View; flat: boolean; geo: Geo; pen?: Pen }) {
  const HEIGHT = geo.H;
  const all = sheet === 'result', slots = flat || all ? view.order : view.slots;
  const top = (b: Kind) => { const l = slots.includes(b) ? slots : view.slots; let y = 0; for (const s of l) { if (s === b) break; y += HEIGHT[s]; } return y; };
  const mine = ops.filter(o => sheet === 'more' ? bundle!.includes(o.who) : o.who === sheet);
  const added = (b: Kind) => b === 'note' || b === 'memo';
  const night = view.owner['hero.scene'];
  const T = (b: Kind, k: string, cls = '') => {
    const f = `${b}.${k}`, win = view.owner[f];
    const own = all || (flat && win && mine.includes(win)) ? win : mine.filter(o => (o.kind === 'set' && o.block === b && o.key === k) || (o.kind === 'insert' && o.block === b)).at(-1);
    const st = own && !all ? view.status.get(own.id) : undefined;
    const has = all || (sheet === 'base' ? !added(b) : !!own);
    const wins = all || (sheet === 'base' ? !win : own === win);
    const show = has && (wins || !flat);
    if (pen) return <div key={k} className={`t ${k} ${cls} ${pen.marks && win ? 'mk' : ''}`} style={win ? pig(win.who) : undefined}>{pen.line(f, valueOf(f, win), win)}</div>;
    return <p key={k} style={sheet === 'more' && own ? pig(own.who) : undefined} className={`t ${k} ${cls} ${st?.state === 'off' ? 'offp' : ''} ${own && !all ? 'piece' : ''} ${show ? '' : 'hid'} ${own && !all && !wins ? 'under' : ''}`}><span>{valueOf(f, own) || '\u00a0'}{st?.why && <em>{st.why}</em>}</span></p>;
  };
  return <div className="pg" style={{ height: slots.reduce((n, s) => n + HEIGHT[s], 0) }}>
    {view.slots.map(b => {
      const gone = !view.order.includes(b);
      const move = mine.find(o => o.kind === 'move' && o.block === b), cut = mine.find(o => o.kind === 'remove' && o.block === b);
      const sceneOp = mine.find(o => o.kind === 'set' && o.block === 'hero' && o.key === 'scene');
      const skin = all || (added(b) ? mine.some(o => o.kind === 'insert' && o.block === b) : sheet === 'base' || (b === 'hero' && !!sceneOp && (view.status.get(sceneOp.id)?.state === 'showing' || !flat)));
      const dark = b === 'hero' && (all || flat ? !!night : !!sceneOp);
      let body: ReactNode;
      if (b === 'stalls') body = <>{T(b, 'title', 'h2')}<div className="three">{['a', 'b', 'c'].map(k => <div key={k}>{T(b, k, 'h3')}{T(b, k + 'd')}</div>)}</div></>;
      else if (b === 'details') body = <>{T(b, 'title', 'h2')}<div className="three">{T(b, 'when')}{T(b, 'where')}{T(b, 'price')}</div></>;
      else body = FIELDS[b].map(k => T(b, k, k === 'title' && added(b) ? 'h2' : ''));
      return <section key={b} onClick={pen && (() => pen.pick(b))} onFocus={pen && (() => pen.pick(b))} className={`s ${b === 'memo' ? 'note' : b} ${pen?.picked === b ? 'picked' : ''} ${dark ? 'night' : ''} ${skin ? 'skin' : ''} ${(flat || all) && gone ? 'gone' : ''}`} style={{ height: HEIGHT[b], transform: `translateY(${top(b)}px)` }}>
        {b === 'hero' && skin && <Scene />}
        {added(b) && sheet === 'base' && !flat && <i className="slot" />}
        {body}
        {!flat && move && <i className="mark">Moved here: {SECTION[b]}</i>}
        {!flat && cut && <i className="mark cut">Removed: {SECTION[b]}</i>}
      </section>;
    })}
  </div>;
});

/** Faint print of the finished page, so a sheet's pieces keep their place when it is read on its own. */
export const Ghost = memo(function Ghost({ view, geo }: { view: View; geo: Geo }) {
  return <div className="print" aria-hidden="true">{view.slots.map(b => <div key={b} className={`g ${b}`} style={{ height: geo.H[b] }}><b>{SECTION[b]}</b></div>)}</div>;
});
export const pig = (s: Sheet) => ({ '--c': s === 'base' || s === 'more' ? 'var(--bone)' : `var(--${s})` }) as CSSProperties;
export const nameOf = (s: Sheet) => s === 'base' ? 'Original' : s === 'more' ? `${Object.keys(PEOPLE).length - 6} others` : PEOPLE[s].name;
export const roleOf = (s: Sheet) => s === 'base' ? 'The page before anyone edited' : s === 'more' ? 'Bundled on one sheet' : PEOPLE[s].role;
