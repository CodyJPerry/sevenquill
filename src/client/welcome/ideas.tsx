import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import type { FromFrame } from '../../shared/blueprint/frame-messages';
import { beliefOf } from '../../shared/mix/designers';
import { loadSaved, type SavedBuild, type SavedName } from '../../shared/saved-builds';
import { bringFontToPage } from '../apps/app-fonts';
import { AppFrame } from '../apps/app-frame';
import { lookStyle } from '../apps/look-style';
import { PlanSketch } from '../apps/plan-sketch';
import { SharedUse } from '../apps/shared-use';
import { useMedia } from '../use-media';
import { usePhone } from '../use-phone';
import { openCopy } from './open-copy';

/** `best` is whose design lands on top. */
const IDEAS: readonly { name: SavedName; words: string; best: string }[] = [
  { name: 'last-light', words: 'A game about keeping a lighthouse lit', best: 'Pip' },
  { name: 'lantern-room', words: 'A website for a small jazz club', best: 'Odile' },
  { name: 'plot-week', words: 'A planner for a vegetable garden', best: 'Pim' },
  { name: 'potluck-pilot', words: 'Something that says what to cook next', best: 'Marlo' },
];
const COMPUTER = 1180, PHONE = 390, SKETCH_MS = 4200, STEP_MS = 60, SKETCH_ROOM = 600, LONGEST_FONT_WAIT_MS = 2500;

/** True once this has been well into view. */
function useSeen(element: RefObject<HTMLElement | null>): boolean {
  const [isSeen, setSeen] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => { if (entry!.isIntersecting) setSeen(true); }, { rootMargin: '-35% 0px -35% 0px' });
    watch.observe(element.current!);
    return () => watch.disconnect();
  }, []);
  return isSeen;
}

/** Pick an idea and watch it get sketched, then designed. All of it is real work from an earlier build, replayed faster. */
export function Ideas() {
  const section = useRef<HTMLElement>(null), table = useRef<HTMLDivElement>(null);
  const isSeen = useSeen(section), isStacked = useMedia('(max-width: 900px)'), isStill = useMedia('(prefers-reduced-motion: reduce)');
  const [chosen, setChosen] = useState<SavedName | null>(null);
  const [made, setMade] = useState<{ name: SavedName; build: SavedBuild } | null>(null), [problem, setProblem] = useState('');
  const name = chosen ?? (isSeen ? IDEAS[0]!.name : null);
  useEffect(() => {
    if (!name) return;
    let isOver = false;
    setProblem('');
    loadSaved(name).then(build => { if (!isOver && build) setMade({ name, build }); }, () => { if (!isOver) setProblem('That one didn’t load. Check your connection and choose it again.'); });
    return () => { isOver = true; };
  }, [name]);
  const choose = (idea: SavedName) => {
    setChosen(idea);
    if (isStacked) table.current!.scrollIntoView({ behavior: isStill ? 'auto' : 'smooth' });
  };
  const isReady = made !== null && made.name === name;
  return (
    <section ref={section} className="ideas" aria-labelledby="ideas-title">
      <div className="ideas-ask">
        <h2 id="ideas-title">What should they design?</h2>
        <p>Choose something. You’ll see it sketched, then designed three ways.</p>
        <ul>{IDEAS.map(({ name: idea, words }) => <li key={idea}><button aria-pressed={idea === name} onClick={() => choose(idea)}>{words}</button></li>)}</ul>
        {problem && <p role="alert">{problem}</p>}
        <p className="ideas-honest">Teams of AI designers made these earlier. Each team was invented for its app, and every design works.</p>
      </div>
      <div ref={table} className="ideas-table">{isReady && <Reveal key={made.name} {...made} isStill={isStill} />}</div>
    </section>
  );
}

function Reveal({ name, build, isStill }: { name: SavedName; build: SavedBuild; isStill: boolean }) {
  const { blueprint, program, designs } = build;
  const writing = useMemo(() => `=== blueprint\n${JSON.stringify(blueprint)}\n=== program\n${program}`, [blueprint, program]);
  const [written, setWritten] = useState(isStill ? writing.length : 0), [settled, setSettled] = useState<ReadonlySet<number>>(new Set()), [hasType, setHasType] = useState(false);
  const [front, setFront] = useState(() => Math.max(0, designs.findIndex(design => design.name === IDEAS.find(idea => idea.name === name)?.best)));
  /** Most recently on top first, so the others keep their order underneath. */
  const [order, setOrder] = useState(() => [front, ...designs.map((_, i) => i).filter(i => i !== front)]);
  const [problem, setProblem] = useState(''), [isCopying, setCopying] = useState(false);
  const [use] = useState(() => new SharedUse()), isPhone = usePhone();
  const app = useMemo(() => ({ blueprint, program }), [blueprint, program]);
  const isSketched = written >= writing.length, hasLanded = isSketched && hasType && settled.has(front);

  useEffect(() => {
    if (isStill) return;
    const began = performance.now();
    const timer = setInterval(() => {
      const share = Math.min(1, (performance.now() - began) / SKETCH_MS);
      setWritten(Math.ceil(share * writing.length));
      if (share === 1) clearInterval(timer);
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [writing, isStill]);
  // Each designer's button is in their own type. Arriving late, it would move the buttons just as someone presses one.
  useEffect(() => {
    const timer = setTimeout(() => setHasType(true), LONGEST_FONT_WAIT_MS);
    void Promise.allSettled(designs.map(({ look }) => bringFontToPage(look.display))).then(() => setHasType(true));
    return () => clearTimeout(timer);
  }, [designs]);

  const bringForward = (who: number) => { setFront(who); setOrder([who, ...order.filter(i => i !== who)]); };
  const mixIt = async () => {
    setCopying(true);
    const reason = await openCopy(name, { base: designs[front]!.name, parts: {} }, use);
    if (reason) { setProblem(reason); setCopying(false); }
  };
  const names = designs.map(design => design.name);
  return (
    <>
      <div className={hasLanded ? 'ideas-sketch done' : 'ideas-sketch'} aria-hidden={hasLanded || undefined}><PlanSketch writing={writing.slice(0, written)} isOver={false} room={SKETCH_ROOM} /></div>
      <div className={hasLanded ? 'fan landed' : 'fan'}>
        {designs.map((design, i) => {
          const rank = order.indexOf(i);
          return (
            <div key={design.name} className="fan-card" data-scroller="" role="region" aria-label={`${design.name}’s design`} tabIndex={0} style={{ ...lookStyle(design.look), '--rank': rank, zIndex: designs.length - rank } as never} inert={rank > 0 || !hasLanded}>
              <AppFrame app={app} mix={design} width={isPhone ? PHONE : COMPUTER} title={`${blueprint.name}, designed by ${design.name}`} use={use} onMessage={(message: FromFrame) => { if (message.type === 'settled') setSettled(before => new Set(before).add(i)); }} />
            </div>
          );
        })}
      </div>
      {hasLanded && (
        <div className="ideas-desk">
          <p role="status">{problem || `${designs[front]!.name}: ${beliefOf(designs[front]!)}`}</p>
          <div className="crew" role="group" aria-label={`Designers of ${blueprint.name}`}>{designs.map((design, i) => <button key={design.name} style={lookStyle(design.look)} aria-pressed={i === front} onClick={() => bringForward(i)}>{design.name}</button>)}</div>
          <button className="go" disabled={isCopying} onClick={() => void mixIt()}>{isCopying ? 'Making your copy…' : `Mix ${blueprint.name}`}</button>
        </div>
      )}
      {!hasLanded && isSketched && <p className="ideas-desk" role="status">{names.slice(0, -1).join(', ')} and {names.at(-1)} are bringing theirs over.</p>}
    </>
  );
}
