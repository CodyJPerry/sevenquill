import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import type { Worn } from '../../shared/blueprint/app-mix';
import type { PartSize } from '../../shared/blueprint/blueprint';
import type { AppPlan, AppSheet } from '../../shared/blueprint/changes';
import type { Look } from '../../shared/blueprint/design';
import type { FromFrame, Mix } from '../../shared/blueprint/frame-messages';
import { beliefOf, type Designer } from '../../shared/mix/designers';
import { bringFontToPage } from './app-fonts';
import { AppFrame } from './app-frame';
import { type AppMixing, WORN } from './app-mixing';
import { lookStyle } from './look-style';
import type { SharedUse } from './shared-use';

export const COMPUTER = 1280, PHONE = 390;
/** How wide one part is drawn when everyone's version of it is side by side. */
export const ALONE: Record<PartSize, number> = { narrow: 340, wide: 760, bar: 1000, full: 1280 };
export const ONE_COLUMN = '.shell{display:grid;grid-template-columns:minmax(0,1fr)}';
/** Long enough that crossing a card on the way to another doesn't redraw the app. */
const TRY_AFTER_MS = 90;

/** What's being chosen: one part, or one of the things that hold the app together. */
type Open = { part: string } | { worn: Worn };
const isWorn = (open: Open): open is { worn: Worn } => 'worn' in open;

type MixScreenProps = { plan: AppPlan; mixing: AppMixing; sheets: Record<string, AppSheet>; use: SharedUse; isPhone: boolean };

/** Your app, large and in use, with everyone's version of whichever part you want to change. */
export function MixScreen({ plan, mixing, sheets, use, isPhone }: MixScreenProps) {
  const { mix, blueprint, designers, nameOf, hasMade, take, wear, said } = mixing;
  const { look, shell, parts, picked, wornFrom } = mix;
  const [open, setOpen] = useState<Open | null>(null), [trying, setTrying] = useState<string | null>(null), [trouble, setTrouble] = useState('');
  const tray = useRef<HTMLUListElement>(null), opener = useRef<HTMLElement | null>(null), timer = useRef(0);
  const isWhole = blueprint.parts.every(({ id }) => id in parts);

  /** The app as it is, or as it would be with one thing by someone else. */
  const withOne = (designer: string): Mix | null => {
    const theirs = sheets[designer];
    if (!look || !open || !theirs) return null;
    const mine: Mix = { look, shell, parts, isBuilding: !isWhole };
    if (!isWorn(open)) return theirs.parts[open.part] ? { ...mine, parts: { ...parts, [open.part]: theirs.parts[open.part]! } } : null;
    if (open.worn === 'shell') return { ...mine, shell: theirs.shell };
    if (!theirs.look) return null;
    const { display, text, radius, ...colors } = theirs.look;
    return { ...mine, look: open.worn === 'type' ? { ...look, display, text, radius } : { ...look, ...colors } };
  };
  const mine = useMemo((): Mix | null => (look && Object.keys(parts).length ? { look, shell, parts, isBuilding: !isWhole } : null), [look, shell, parts, isWhole]);
  const worn = useMemo(() => (trying && withOne(trying)) || mine, [trying, mine, open, sheets]);

  const titleOf = (part: string) => blueprint.parts.find(({ id }) => id === part)?.title ?? 'This part';
  const title = !open ? '' : isWorn(open) ? WORN.find(([what]) => what === open.worn)![1] : titleOf(open.part);
  const current = !open ? null : isWorn(open) ? wornFrom[open.worn] : picked[open.part]?.designer ?? null;
  const newer = open && !isWorn(open) ? picked[open.part]?.newer ?? null : null;
  const makers = !open ? [] : designers.filter(({ id }) => hasMade(id, isWorn(open) ? (open.worn === 'shell' ? 'shell' : 'look') : `part ${open.part}`));

  const stopTrying = () => { clearTimeout(timer.current); setTrying(null); };
  const tryOn = (designer: string, delay = TRY_AFTER_MS) => { clearTimeout(timer.current); timer.current = window.setTimeout(() => setTrying(designer), delay); };
  useEffect(() => () => clearTimeout(timer.current), []);
  const show = (next: Open, from: HTMLElement) => {
    const isSame = open && JSON.stringify(open) === JSON.stringify(next);
    stopTrying();
    opener.current = from;
    setOpen(isSame ? null : next);
    // Brings the part to the top, so everyone's versions below never cover it.
    if (!isSame && !isWorn(next)) from.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  // The keyboard goes to the versions, starting on the one in use.
  useEffect(() => {
    const cards = tray.current;
    if (!cards) return;
    const card = cards.querySelector<HTMLElement>('.current button') ?? cards.querySelector<HTMLElement>('li button');
    card?.focus({ preventScroll: true });
    if (card) cards.scrollLeft = card.offsetLeft - (cards.clientWidth - card.offsetWidth) / 2;
  }, [open]);
  const close = () => { stopTrying(); setOpen(null); opener.current?.focus({ preventScroll: true }); };
  const keep = (designer: string) => {
    if (!open) return;
    if (designer === current && !newer) return close();
    if (isWorn(open)) wear(open.worn, designer); else take(designer, open.part);
    stopTrying();
  };
  const hear = (message: FromFrame) => {
    if (message.type === 'state') setTrouble('');
    if (message.type === 'stopped') setTrouble('That took too long, so it was stopped. Nothing you did was lost.');
    if (message.type === 'broken') setTrouble(`This app can’t run: ${message.reason}`);
  };
  const pin = (part: string) => (
    <button aria-expanded={!!open && !isWorn(open) && open.part === part} aria-label={picked[part] ? `Swap ${titleOf(part)}, by ${nameOf(picked[part].designer)}` : `Choose ${titleOf(part)}`} onClick={event => show({ part }, event.currentTarget)}>{picked[part] ? 'Swap' : 'Choose'}</button>
  );
  const shown = designers.find(({ id }) => id === (trying ?? current));
  return (
    <div className={open ? 'mix open' : 'mix'} onKeyDown={(event: KeyboardEvent) => { if (event.key === 'Escape' && open) close(); }}>
      <section className="mix-bar" aria-label="Your app’s look">
        <p role="status">{trouble || said || (isWhole ? 'Use it like a real app. Press Swap on any part to see how the others designed it.' : 'Press Choose on an empty part to see who designed one.')}</p>
        <div role="group" aria-label="What holds it together">{look && WORN.map(([what, label]) => (
          <button key={what} aria-expanded={!!open && isWorn(open) && open.worn === what} onClick={event => show({ worn: what }, event.currentTarget)}>
            <span>{label}</span><Hint what={what} look={look} /><b>{wornFrom[what] ? nameOf(wornFrom[what]) : 'Nobody'}</b>
          </button>
        ))}</div>
      </section>
      <main className="mix-stage" aria-label="Your app" style={worn ? { ...lookStyle(worn.look), background: worn.look.paper } : undefined}>
        {worn ? <AppFrame app={plan} mix={worn} width={isPhone ? PHONE : COMPUTER} title={`Your ${blueprint.name}`} use={use} pins={pin} marked={open && !isWorn(open) ? open.part : null} onMessage={hear} /> : <p className="mix-none">Your app has no colors or type while those designers are off. Turn someone back on under All designs.</p>}
      </main>
      {open && look && (
        <section className="tray" aria-label={`Everyone’s ${title}`}>
          <header><h2>{title}</h2><p>{shown ? `${trying && trying !== current ? 'Trying ' : ''}${shown.name}: ${beliefOf(shown)}` : 'Nobody’s yet. Pick one.'}</p><button className="ghost" onClick={close}>Close</button></header>
          <ul ref={tray} className={isWorn(open) ? `worn ${open.worn}` : blueprint.parts.find(({ id }) => id === open.part)!.size}>{makers.map(designer => {
            const isCurrent = designer.id === current && !newer, isOlder = designer.id === current && !!newer;
            const what = `${designer.name}’s ${title}`;
            return (
              <li key={designer.id} className={designer.id === current ? 'current' : ''}>
                <Sample {...{ designer, open, plan, use, isPhone }} look={look} parts={parts} sheet={sheets[designer.id]!} />
                <button aria-label={isCurrent ? `In your app: ${what}` : isOlder ? `Keep the newer one, ${what}` : `Keep ${what}`} aria-current={isCurrent || undefined}
                  onPointerEnter={({ pointerType }) => { if (pointerType === 'mouse') tryOn(designer.id); }} onPointerLeave={stopTrying}
                  onFocus={({ currentTarget }) => { if (currentTarget.matches(':focus-visible')) tryOn(designer.id); }} onBlur={stopTrying} onClick={() => keep(designer.id)}>
                  <span>{isCurrent ? 'In your app' : isOlder ? 'Keep the newer one' : 'Keep'}</span>{' '}<b>{designer.name}</b>
                </button>
              </li>
            );
          })}</ul>
        </section>
      )}
    </div>
  );
}

const SWATCHES = ['paper', 'panel', 'ink', 'main', 'second'] as const;
/** A glimpse of what's chosen now. */
function Hint({ what, look }: { what: Worn; look: Look }): ReactNode {
  useEffect(() => { void bringFontToPage(look.display); }, [look.display]);
  if (what === 'colors') return <i className="swatches" aria-hidden="true">{SWATCHES.map(name => <i key={name} style={{ background: look[name] }} />)}</i>;
  if (what === 'type') return <i className="aa" style={{ fontFamily: `"${look.display}"` }} aria-hidden="true">Aa</i>;
  return null;
}

type SampleProps = { designer: Designer; open: Open; plan: AppPlan; use: SharedUse; look: Look; parts: Record<string, string>; sheet: AppSheet; isPhone: boolean };
/** One designer's version, in your app's colors and type, because that's how you'd get it. */
function Sample({ designer, open, plan, use, look, parts, sheet, isPhone }: SampleProps) {
  const theirs = sheet.look;
  useEffect(() => { if (theirs) { void bringFontToPage(theirs.display); void bringFontToPage(theirs.text); } }, [theirs]);
  const part = isWorn(open) ? null : open.part, isShell = isWorn(open) && open.worn === 'shell';
  const mix = useMemo((): Mix | null => (part ? { look, shell: ONE_COLUMN, parts: { [part]: sheet.parts[part]! } } : isShell ? { look, shell: sheet.shell, parts } : null), [part, isShell, look, parts, sheet]);
  if (mix) {
    const size = part ? plan.blueprint.parts.find(({ id }) => id === part)!.size : null;
    return <div className="sample" style={{ background: look.paper }} inert><AppFrame app={plan} mix={mix} width={size ? (isPhone ? PHONE : ALONE[size]) : COMPUTER} title={`${designer.name}’s version`} use={use} /></div>;
  }
  if (!theirs || !isWorn(open)) return null;
  if (open.worn === 'colors') return <div className="sample colors" aria-hidden="true">{SWATCHES.map(name => <i key={name} style={{ background: theirs[name] }} />)}</div>;
  return <div className="sample type" style={lookStyle({ ...look, display: theirs.display, text: theirs.text, radius: theirs.radius })} aria-hidden="true"><b>{plan.blueprint.name}</b><p>{plan.blueprint.about}</p></div>;
}
