import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as PE } from 'react';
import { type Geo, type Op, type Sheet, type View, type Who } from './model';
import { Ghost, SheetPage, nameOf, pig, roleOf } from './page';
import { Quill } from './quill';

/** Where a sheet sits. Screen position and scale, a camera turn, then the sheet's own offset inside the pile. */
type Pose = { x: number; y: number; s: number; rx: number; ry: number; rz: number; ox: number; oy: number; oz: number; o: number; back: number };
const KEYS = ['x', 'y', 's', 'rx', 'ry', 'rz', 'ox', 'oy', 'oz', 'o', 'back'] as const;
const DEPTH = 4200, rad = Math.PI / 180;
type Pt = [number, number];

function matrix(p: Pose, W: number, H: number) {
  const persp = new DOMMatrix(); persp.m34 = -1 / DEPTH;
  return new DOMMatrix().translateSelf(p.x, p.y).scaleSelf(p.s, p.s, 1).multiplySelf(persp)
    .rotateAxisAngleSelf(1, 0, 0, p.rx).rotateAxisAngleSelf(0, 1, 0, p.ry).rotateAxisAngleSelf(0, 0, 1, p.rz)
    .translateSelf(p.ox, p.oy, p.oz).translateSelf(-W / 2, -H / 2);
}
const at = (m: DOMMatrix, x: number, y: number): Pt => { const q = m.transformPoint({ x, y, z: 0, w: 1 }); return [q.x / q.w, q.y / q.w]; };

/** Scales and centers a set of poses so every corner lands inside the box. */
function fit(poses: Pose[], W: number, H: number, box: { x: number; y: number; w: number; h: number }, max = 1) {
  let l = 1e9, t = 1e9, r = -1e9, b = -1e9;
  for (const p of poses) { const m = matrix(p, W, H); for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) { const [a, c] = at(m, x, y); l = Math.min(l, a); r = Math.max(r, a); t = Math.min(t, c); b = Math.max(b, c); } }
  const s = Math.min(box.w / (r - l), box.h / (b - t), max);
  const dx = box.x + (box.w - (r - l) * s) / 2 - l * s, dy = box.y + (box.h - (b - t) * s) / 2 - t * s;
  for (const p of poses) { p.x = p.x * s + dx; p.y = p.y * s + dy; p.s *= s; }
}
const zero = (): Pose => ({ x: 0, y: 0, s: 1, rx: 0, ry: 0, rz: 0, ox: 0, oy: 0, oz: 0, o: 1, back: 0 });
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export type StageProps = {
  bundle: Who[]; geo: Geo; intro: boolean; sheets: Sheet[]; ops: Op[]; view: View; off: Set<Who>; apart: boolean; front: number; focus: boolean; calm: boolean;
  turn: number; tilt: number; scroll: number;
  setTurn: (t: number) => void; setTilt: (t: number) => void; 
  bring: (i: number) => void; step: (i: number) => void; flip: (w: Who | 'more') => void;
};

export function Stage(p: StageProps) {
  const { bundle, geo, intro, sheets, ops, view, off, apart, front, focus, calm, turn, tilt, scroll } = p, { W, H: HEIGHT, narrow: phone } = geo;
  const box = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 0, h: 0 }), [near, setNear] = useState<number | null>(null);
  const els = useRef<(HTMLElement | null)[]>([]), tabs = useRef<(HTMLElement | null)[]>([]), lines = useRef<(SVGPathElement | null)[]>([]);
  const cur = useRef<Pose[]>([]), vel = useRef<Pose[]>([]), tabNow = useRef<number[][]>([]);
  const drag = useRef<{ x: number; y: number; t: number; i: number; s: number; moved: boolean; id: number } | null>(null), [slide, setSlide] = useState(0);
  const H = view.slots.reduce((n, s) => n + HEIGHT[s], 0), Hflat = view.order.reduce((n, s) => n + HEIGHT[s], 0);

  useLayoutEffect(() => {
    const el = box.current!, f = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    f(); const r = new ResizeObserver(f); r.observe(el); return () => r.disconnect();
  }, []);

  const isOff = (s: Sheet) => s === 'more' ? bundle.every(b => off.has(b)) : s !== 'base' && off.has(s);
  const { w, h } = size, tabW = phone ? 138 : 206, N = sheets.length;

  // Target pose, paint order and tab side for every sheet.
  const goal = useMemo(() => {
    const flatS = Math.min((w - (phone ? 24 : 80)) / W, 1), out: { pose: Pose; z: number }[] = [];
    if (!w) return out;
    const flat = (): Pose => ({ ...zero(), s: flatS, x: w / 2, y: H / 2 * flatS + 20 - scroll });
    if (!apart) return sheets.map((_, i) => ({ pose: flat(), z: i }));

    {
      const gap = (N > 5 ? 185 : 250) * (phone ? 1.45 : 1), room = focus ? 0 : near;
      const poses = sheets.map((s, i) => {
        const q = zero(); q.rx = tilt; q.rz = turn;
        q.oz = i * gap + (room !== null && i > room ? gap * .7 : 0);
        q.back = s === 'base' ? 1 : 0;
        return q;
      });
      const side = !phone && focus;
      fit(poses, W, H, side ? { x: 24, y: 40, w: w * .4, h: h - 80 } : { x: 16, y: 22, w: w - tabW - (phone ? 6 : 60), h: h - 44 });
      if (focus) {
        const f = poses[front]; Object.assign(f, zero(), { back: 1 });
        // On a phone the sheet fills the width and slides under your finger, so its words stay readable.
        if (side) fit([f], W, H, { x: w * .47, y: 24, w: w * .5, h: h - 48 });
        else { f.s = (w - 28) / W; f.x = w / 2; f.y = H / 2 * f.s + 14 - slide; }
        poses.forEach((q, i) => { if (i !== front) q.o = phone ? .0 : .42; });
      }
      return poses.map((pose, i) => ({ pose, z: focus && i === front ? 50 : i }));
    }

  }, [w, h, W, phone, tabW, sheets, N, H, apart, front, focus, turn, tilt, scroll, near, slide]);

  // One spring loop writes straight to the page, so a new target takes over mid-move without a jump.
  useEffect(() => {
    if (!goal.length) return;
    let raf = 0, last = performance.now();
    const fresh = cur.current.length !== goal.length;
    if (fresh) { cur.current = goal.map(g => ({ ...g.pose })); vel.current = goal.map(() => ({ ...zero(), s: 0, o: 0 })); tabNow.current = []; }
    const jump = calm || fresh;
    if (calm && !fresh && !drag.current?.moved) box.current?.animate([{ opacity: .25 }, { opacity: 1 }], { duration: 180 });
    const draw = (snap: boolean) => {
      const place: { i: number; ax: number; ay: number; tx: number; ty: number }[] = [];
      goal.forEach((g, n) => {
        const c = cur.current[n], el = els.current[n]; if (!el) return;
        const m = matrix(c, W, H); el.style.transform = m.toString(); el.style.zIndex = String(g.z); el.style.opacity = String(clamp(c.o, 0, 1));
        el.style.setProperty('--back', String(clamp(c.back, 0, 1)));
        const i = n; {
          const [ax, ay] = ([[0, 0], [W, 0], [0, H], [W, H]] as Pt[]).map(q => at(m, ...q)).reduce((a, b) => b[0] > a[0] ? b : a);
          place.push({ i, ax, ay, tx: w - tabW - (phone ? 6 : 18), ty: ay - 22 });
        }
      });
      if (place.length) { // keep names at least a finger apart, whatever the angle
        place.sort((a, b) => b.i - a.i); const min = 48;
        place.forEach((q, k) => { if (k) q.ty = Math.max(q.ty, place[k - 1].ty + min); });
        const over = place.at(-1)!.ty - (h - 50); if (over > 0) place.forEach(q => { q.ty -= over; });
        for (let k = place.length - 2; k >= 0; k--) place[k].ty = Math.min(place[k].ty, place[k + 1].ty - min);
      }
      for (const q of place) {
        const t = tabs.current[q.i], ln = lines.current[q.i]; if (!t) continue;
        const o = tabNow.current[q.i] ??= [q.tx, q.ty];
        o[0] += (q.tx - o[0]) * (snap ? 1 : .3); o[1] += (q.ty - o[1]) * (snap ? 1 : .3);
        t.style.transform = `translate(${o[0]}px,${o[1]}px)`;
        ln?.setAttribute('d', `M${q.ax} ${q.ay}L${o[0] - 10} ${o[1] + 22}H${o[0]}`);
      }
    };
    if (jump) { goal.forEach((g, n) => { cur.current[n] = { ...g.pose }; }); draw(true); return; }
    const K = drag.current?.moved ? 520 : 150, C = 2 * Math.sqrt(K) * .92;
    let still = 0;
    const tick = (t: number) => {
      let left = Math.min(.05, (t - last) / 1000), go = 0; last = t;
      while (left > 0) {
        const dt = Math.min(left, 1 / 120); left -= dt;
        goal.forEach((g, n) => { const c = cur.current[n], v = vel.current[n]; for (const k of KEYS) { v[k] += ((g.pose[k] - c[k]) * K - v[k] * C) * dt; c[k] += v[k] * dt; } });
      }
      goal.forEach((g, n) => { for (const k of KEYS) go = Math.max(go, Math.abs(g.pose[k] - cur.current[n][k]) * (k === 's' || k === 'o' || k === 'back' ? 400 : 1)); });
      still = go < .08 ? still + 1 : 0;
      draw(false);
      if (still < 24) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [goal, calm, W, H, w, h, phone, tabW]);

  const maxSlide = phone && focus ? Math.max(0, H * (w - 28) / W + 28 - h) : 0;
  useEffect(() => setSlide(0), [front, focus]);

  const down = (e: PE) => { if (e.button || (e.target as Element).closest('button')) return; drag.current = { x: e.clientX, y: e.clientY, t: turn, i: tilt, s: slide, moved: false, id: e.pointerId }; };
  const move = (e: PE) => {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    if (!d.moved) { d.moved = true; box.current!.setPointerCapture(d.id); }
    if (!apart) return;
    if (focus) { if (maxSlide) setSlide(clamp(d.s - dy, 0, maxSlide)); return; }
    p.setTurn(clamp(d.t + dx * .28, -80, 80)); p.setTilt(clamp(d.i - dy * .16, 0, 74));
  };
  const up = (e: PE) => {
    const d = drag.current; drag.current = null; if (!d) return;
    if (d.moved) return;
    const hit = (e.target as Element).closest<HTMLElement>('[data-i]'); if (!apart || !hit) return;
    const i = +hit.dataset.i!; if (i < 0) return;
    if (focus && i === front) p.bring(-1); else p.bring(i);
  };

  return <div ref={box} className={`stage stack ${geo.narrow ? 'narrow' : ''} ${apart ? 'apart' : 'flat'} ${focus ? 'focus' : ''} ${phone ? 'phone' : ''}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; }}>
    {sheets.map((s, i) => <div key={s} ref={el => { els.current[i] = el; }} data-i={i} className={`sheet ${s} ${isOff(s) ? 'out' : ''} ${i === front && apart && !intro ? 'front' : ''}`} style={{ ...pig(s), width: W, height: apart ? H : Hflat }}
      aria-hidden={!focus || i !== front}>
      <div className="film" /><div className="back">{s !== 'base' && <Ghost view={view} geo={geo} />}</div>
      <SheetPage sheet={s} ops={ops} view={view} flat={!apart} geo={geo} bundle={bundle} />
      {s === 'you' && apart && !ops.some(o => o.who === 'you') && <p className="blank">Your sheet. Nothing on it yet.</p>}
    </div>)}
    <svg className="leads" aria-hidden="true">{sheets.map((s, i) => <path key={s} ref={el => { lines.current[i] = el; }} style={pig(s)} />)}</svg>
    <ul className="tabs" aria-label="Sheets" inert={!apart || focus}>
      {sheets.map((s, i) => { const on = !isOff(s);
        return <li key={s} ref={el => { tabs.current[i] = el; }} className={`tab ${on ? '' : 'isoff'} ${i === front && !intro ? 'cur' : ''}`} style={{ ...pig(s), width: tabW }} onPointerEnter={e => e.pointerType === 'mouse' && setNear(i)} onPointerLeave={() => setNear(null)}>
          <button className="pick" onClick={e => { p.bring(i); e.currentTarget.closest('main')?.focus({ preventScroll: true }); }} onFocus={() => setNear(i)} onBlur={() => setNear(null)} aria-label={`${s === 'more' ? `Open ${nameOf(s)}` : `Bring ${s === 'you' ? 'your sheet' : nameOf(s)} forward`}. ${roleOf(s)}${on ? '' : '. Switched off'}`}>
            <Quill who={s} size={26} /><span>{nameOf(s)}{s === 'claude' && <i>AI</i>}</span>
          </button>
          {s !== 'base' && <Switch who={s} on={on} set={() => p.flip(s)} label={`Show ${s === 'you' ? 'your' : nameOf(s) + '’s'} sheet`} />}
        </li>; })}
    </ul>
  </div>;
}

export function Switch({ on, set, label, who }: { on: boolean; set: () => void; label: string; who: Sheet }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="sw" style={pig(who)} onClick={set}><i /></button>;
}
