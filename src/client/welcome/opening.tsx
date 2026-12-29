import { type CSSProperties, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FromFrame, Mix } from '../../shared/blueprint/frame-messages';
import { beliefOf } from '../../shared/mix/designers';
import type { SavedBuild } from '../../shared/saved-builds';
import { bringFontToPage } from '../apps/app-fonts';
import { AppFrame } from '../apps/app-frame';
import { lookStyle } from '../apps/look-style';
import { SharedUse } from '../apps/shared-use';
import { Brand } from '../quill';
import { useMedia } from '../use-media';
import { usePhone } from '../use-phone';
import { fitWords } from './fit-words';
import { openCopy } from './open-copy';

const HOLD_MS = 7000, SWEEP_MS = 1700, LONGEST_WAIT_MS = 2500;
const COMPUTER = 1180, PHONE = 390;
const WORDS = ['One app.', 'Every designer’s version.', 'Keep the best parts.'];
const EASE = 'cubic-bezier(.6,.05,.3,1)';

/** Two copies of the page take turns: the one behind gets the next designer ready, then the one in front is wiped away. */
type Show = {
  front: 0 | 1;
  worn: readonly [number, number];
  sweepingTo: number | null;
  /** Chosen while a sweep was under way. It starts as soon as that one ends. */
  wanted: number | null;
};
const wearing = (front: 0 | 1, inFront: number, behind: number): Show['worn'] => (front === 0 ? [inFront, behind] : [behind, inFront]);

function mixOf({ designs }: SavedBuild, who: number, kept: Record<string, number>): Mix {
  const { look, shell, parts } = designs[who]!;
  return { look, shell, parts: { ...parts, ...Object.fromEntries(Object.entries(kept).map(([part, by]) => [part, designs[by]!.parts[part]!])) } };
}

/** One working app that changes hands. Everything is redrawn by the next designer, headline included, and what you typed or kept stays. */
export function Opening({ build }: { build: SavedBuild }) {
  const { blueprint, designs } = build;
  const isStill = useMedia('(prefers-reduced-motion: reduce)'), isPhone = usePhone();
  const [show, setShow] = useState<Show>({ front: 0, worn: [0, 1], sweepingTo: null, wanted: null });
  const [kept, setKept] = useState<Record<string, number>>({});
  const [isPaused, setPaused] = useState(isStill), [isAway, setAway] = useState(false);
  const [deskWears, setDeskWears] = useState(0), [note, setNote] = useState(''), [isCopying, setCopying] = useState(false);
  const [use] = useState(() => new SharedUse());
  const stage = useRef<HTMLElement>(null), desk = useRef<HTMLDivElement>(null), feather = useRef<HTMLDivElement>(null);
  const layers = useRef<(HTMLDivElement | null)[]>([null, null]), drawn = useRef<(Mix | null)[]>([null, null]), whenDrawn = useRef<(() => void) | null>(null);
  const { front, worn, sweepingTo, wanted } = show, back = front === 0 ? 1 : 0, now = worn[front];
  /** Whoever was asked for last, even if the page hasn't got there yet. */
  const chosen = wanted ?? sweepingTo ?? now;
  const first = useMemo(() => mixOf(build, worn[0], kept), [build, worn[0], kept]), second = useMemo(() => mixOf(build, worn[1], kept), [build, worn[1], kept]);
  const mixes = useRef([first, second]);
  mixes.current = [first, second];
  const app = useMemo(() => ({ blueprint: build.blueprint, program: build.program }), [build]);

  const change = useCallback((who: number) => setShow(show => {
    if (show.sweepingTo !== null) return { ...show, wanted: who };
    const inFront = show.worn[show.front];
    return inFront === who ? show : { ...show, worn: wearing(show.front, inFront, who), sweepingTo: who };
  }), []);

  // The sweep waits for the next design to be drawn and its type to arrive, or people would watch it load.
  useEffect(() => {
    if (sweepingTo === null) return;
    const layer = layers.current[back]!, leaving = layers.current[front]!, { look } = designs[sweepingTo]!, playing: Animation[] = [], timers: number[] = [];
    let isOver = false;
    const isDrawn = new Promise<void>(done => {
      const check = () => { if (drawn.current[back] === mixes.current[back]) done(); };
      whenDrawn.current = check;
      check();
    });
    const wait = (ms: number) => new Promise<void>(done => { timers.push(window.setTimeout(done, ms)); });
    const sweep = async () => {
      await Promise.race([Promise.all([isDrawn, bringFontToPage(look.display), bringFontToPage(look.text)]), wait(LONGEST_WAIT_MS)]);
      if (isOver) return;
      fitWords(layer, desk.current!);
      if (isStill) setDeskWears(sweepingTo);
      else {
        const { offsetWidth: wide, offsetHeight: tall } = stage.current!, timing = { duration: SWEEP_MS, easing: EASE }, steps = 10;
        leaving.classList.add('leaving');
        // The one on top is wiped away. Uncovering the new one instead would leave it blank, because browsers don't draw a sealed frame that's completely clipped.
        const uncover = leaving.animate([{ clipPath: 'polygon(0 0, 114% 0, 114% 100%, -14% 100%)' }, { clipPath: 'polygon(114% 0, 114% 0, 114% 100%, 100% 100%)' }], { ...timing, fill: 'forwards' });
        // The quill rides the edge up and down, the way someone fills in a page.
        const ride = feather.current!.animate(Array.from({ length: steps + 1 }, (_, i) => {
          const t = i / steps, y = i % 2 ? 0.2 : 0.78;
          return { transform: `translate(${wide * (1.14 * t - 0.14 * y)}px, ${tall * y}px) rotate(${i % 2 ? -8 : 7}deg)`, opacity: i === steps ? 0 : 1 };
        }), timing);
        playing.push(uncover, ride);
        timers.push(window.setTimeout(() => setDeskWears(sweepingTo), SWEEP_MS * 0.3));
        await uncover.finished.catch(() => {});
        if (isOver) return;
      }
      // The one that was covered starts on whoever is next, well before they're needed.
      const next = (sweepingTo + 1) % designs.length;
      setShow(({ wanted }) => {
        const isGoingOn = wanted !== null && wanted !== sweepingTo;
        return { front: back, worn: wearing(back, sweepingTo, isGoingOn ? wanted : next), sweepingTo: isGoingOn ? wanted : null, wanted: null };
      });
    };
    void sweep();
    return () => { isOver = true; whenDrawn.current = null; timers.forEach(clearTimeout); playing.forEach(one => one.cancel()); leaving.classList.remove('leaving'); };
  }, [sweepingTo]);

  useEffect(() => {
    if (isPaused || isAway || sweepingTo !== null) return;
    const timer = setInterval(() => { if (!document.hidden) change((now + 1) % designs.length); }, HOLD_MS);
    return () => clearInterval(timer);
  }, [isPaused, isAway, sweepingTo, now, change, designs.length]);

  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => setAway(entry!.intersectionRatio < 0.4), { threshold: 0.4 });
    watch.observe(stage.current!);
    return () => watch.disconnect();
  }, []);

  const pause = useCallback((why: string) => { setPaused(true); setNote(why); }, []);
  // Clicking into a sealed frame takes the focus out of this page, which is the first sign that someone is using the app.
  useEffect(() => {
    const leave = () => setTimeout(() => { if (stage.current?.contains(document.activeElement) && document.activeElement?.tagName === 'IFRAME') pause('Paused while you use it. What you type stays when the designer changes.'); });
    window.addEventListener('blur', leave);
    return () => window.removeEventListener('blur', leave);
  }, [pause]);

  useLayoutEffect(() => {
    const fit = () => layers.current.forEach(layer => layer && fitWords(layer, desk.current!));
    fit();
    for (const who of worn) for (const name of [designs[who]!.look.display, designs[who]!.look.text]) void bringFontToPage(name).then(fit);
    const watch = new ResizeObserver(() => requestAnimationFrame(fit));
    watch.observe(desk.current!);
    watch.observe(stage.current!);
    return () => watch.disconnect();
  }, [designs, worn]);

  const hear = (layer: 0 | 1) => (message: FromFrame) => {
    if (message.type === 'settled') { drawn.current[layer] = mixes.current[layer]!; whenDrawn.current?.(); }
    if (message.type === 'state' && layer === front) pause('Paused while you use it. What you do stays when the designer changes.');
    if (message.type === 'stopped') setNote('That took too long, so it was stopped. Nothing you did was lost.');
  };
  const keep = (part: string) => {
    const { title } = blueprint.parts.find(({ id }) => id === part)!, isKept = part in kept;
    const { [part]: _dropped, ...others } = kept;
    setKept(isKept ? others : { ...kept, [part]: now });
    setNote(isKept ? `${title} changes with the rest again.` : `${designs[now]!.name}’s ${title} stays, in whatever colors come next.`);
  };
  const pin = (part: string) => {
    const by = kept[part], { title } = blueprint.parts.find(({ id }) => id === part)!;
    return <button aria-pressed={by !== undefined} aria-label={by === undefined ? `Keep ${designs[now]!.name}’s ${title}` : `${title}: you kept ${designs[by]!.name}’s. Let it change again`} onClick={() => keep(part)}>{by === undefined ? 'Keep' : `${designs[by]!.name}’s`}</button>;
  };
  const mixIt = async () => {
    setCopying(true);
    setPaused(true);
    const problem = await openCopy('headroom', { base: designs[chosen]!.name, parts: Object.fromEntries(Object.entries(kept).map(([part, by]) => [part, designs[by]!.name])) }, use);
    if (problem) { setNote(problem); setCopying(false); }
  };
  const count = Object.keys(kept).length;
  const scrolled = useRef<(HTMLDivElement | null)[]>([null, null]);

  return (
    <section ref={stage} className="opening" aria-label={`${blueprint.name}, a working app`}>
      <h1 className="only-read">Sevenquill. {WORDS.join(' ')}</h1>
      {([0, 1] as const).map(layer => {
        const design = designs[worn[layer]]!, isFront = layer === front;
        return (
          <div key={layer} ref={element => { layers.current[layer] = element; }} className={isFront ? 'opening-layer front' : 'opening-layer'} style={lookStyle(design.look)} inert={!isFront}>
            <div className="opening-say" aria-hidden="true">
              <p className="opening-big">{WORDS.map(line => <span key={line}>{line} </span>)}</p>
              <p className="opening-who"><b>{design.name}</b><span>{beliefOf(design)}</span></p>
            </div>
            <div ref={element => { scrolled.current[layer] = element; }} className="opening-view" data-scroller="" onScroll={() => { if (isFront) scrolled.current[back]!.scrollTop = scrolled.current[layer]!.scrollTop; }}>
              <AppFrame app={app} mix={layer === 0 ? first : second} width={isPhone ? PHONE : COMPUTER} title={`${blueprint.name}, designed by ${design.name}`} use={use} pins={isFront ? pin : undefined} onMessage={hear(layer)} />
            </div>
          </div>
        );
      })}
      <div ref={feather} className="opening-feather" style={lookStyle(designs[sweepingTo ?? now]!.look)} aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M5 2C14 1 25 7 26 24l-3.4-1.2.4 3.4C11 24 4 14 5 2z" fill="var(--main)" /><path d="M7 5L30 31" fill="none" stroke="var(--second)" strokeWidth="1.8" strokeLinecap="round" /></svg></div>
      <header className="opening-brand"><Brand /></header>
      <div ref={desk} className="opening-desk" style={lookStyle(designs[deskWears]!.look) as CSSProperties}>
        <div className="crew" role="group" aria-label="Designers">{designs.map(({ name }, i) => <button key={name} aria-pressed={i === chosen} onClick={() => { pause(''); change(i); }}>{name}</button>)}</div>
        <div className="opening-acts">
          <button className="mix-it" disabled={isCopying} onClick={() => void mixIt()}>{isCopying ? 'Making your copy…' : count ? `Mix this app (${count} kept)` : 'Mix this app'}</button>
          <button onClick={() => { if (!isPaused) return pause(''); setPaused(false); setNote(''); change((now + 1) % designs.length); }}>{isPaused ? 'Keep it changing' : 'Pause'}</button>
        </div>
        <p className="opening-note" role="status">{note || 'Designed earlier by AI. It works, so press something.'}</p>
      </div>
    </section>
  );
}
