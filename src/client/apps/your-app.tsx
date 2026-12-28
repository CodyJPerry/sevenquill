import { type Ref, useEffect, useMemo, useRef, useState } from 'react';
import type { AppPlan } from '../../shared/blueprint/changes';
import type { Mix } from '../../shared/blueprint/frame-messages';
import { AppFrame } from './app-frame';
import { type AppMixing, WORN } from './app-mixing';
import type { SharedUse } from './shared-use';

type YourAppProps = { plan: AppPlan; mixing: AppMixing; use: SharedUse; width: number; landing: Ref<HTMLDivElement>; isFull: boolean; onFull: (isFull: boolean) => void };

/** The app everyone on the page is building, working the whole time, with who made each part. */
export function YourApp({ plan, mixing, use, width, landing, isFull, onFull }: YourAppProps) {
  const { mix, blueprint, designers, chosen, hasMade, nameOf, isOff, take, putBack, wear, flip, said } = mixing;
  const { look, shell, parts, picked, wornFrom } = mix;
  const [isNarrow, setNarrow] = useState(false);
  const opener = useRef<HTMLButtonElement>(null), closer = useRef<HTMLButtonElement>(null), wasFull = useRef(false);
  const count = Object.keys(picked).length, all = blueprint.parts.length;
  // It always keeps a place for a part nobody has picked, so the app never closes up around a hole.
  const worn = useMemo((): Mix | null => (look && Object.keys(parts).length ? { look, shell, parts, isBuilding: true } : null), [look, shell, parts]);

  useEffect(() => {
    if (isFull) closer.current?.focus();
    else if (wasFull.current) opener.current?.focus();
    wasFull.current = isFull;
    document.body.style.overflow = isFull ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isFull]);

  // Full size is this same element grown to fill the window. Moving a frame would restart the app in it.
  return (
    <section className={isFull ? 'your-app full' : 'your-app'} aria-label="Your app" {...(isFull ? { role: 'dialog', 'aria-modal': true } : { role: 'complementary' })} onKeyDown={event => { if (isFull && event.key === 'Escape') onFull(false); }}>
      <header>
        <h2>Your app</h2>
        <p>{count ? `${count} of ${all} parts` : 'Nothing yet'}</p>
        {isFull ? (
          <div className="app-tools">
            <button aria-pressed={!isNarrow} onClick={() => setNarrow(false)}>Computer</button><button aria-pressed={isNarrow} onClick={() => setNarrow(true)}>Phone</button>
            <button onClick={() => use.startOver()}>Start over</button><button ref={closer} className="go" onClick={() => onFull(false)}>Back to the designers</button>
          </div>
        ) : <button ref={opener} className="ghost" disabled={!worn} onClick={() => onFull(true)}>Use it full size</button>}
      </header>
      <p className="your-said" role="status">{said}</p>
      <div ref={landing} className="your-stage" style={look ? { background: look.paper } : undefined}>
        {worn ? <div inert={!isFull}><AppFrame app={plan} mix={worn} width={isFull && isNarrow ? 390 : width} title={`Your ${blueprint.name}`} use={use} /></div>
          : <p>{count ? 'Your app has no colors or type while those designers are off.' : 'Open a design and take a part you like. It lands here, still working. Mix as many designers as you want.'}</p>}
      </div>
      {!isFull && (
        <>
          {count > 0 && (
            <fieldset className="your-choices"><legend>What holds it together</legend>{WORN.map(([what, label]) => (
              <label key={what}>{label}
                <select value={wornFrom[what] ?? ''} onChange={event => wear(what, event.target.value)}>
                  {wornFrom[what] === null && <option value="">Nobody’s</option>}
                  {designers.filter(({ id }) => hasMade(id, what === 'shell' ? 'shell' : 'look')).map(({ id, name }) => <option key={id} value={id}>{name}’s</option>)}
                </select>
              </label>
            ))}</fieldset>
          )}
          <fieldset className="your-choices"><legend>Who made each part</legend>{blueprint.parts.map(({ id, title }) => {
            const now = picked[id];
            return (
              <div key={id}>
                <label>{title}
                  <select value={now?.designer ?? ''} onChange={event => (event.target.value ? take(event.target.value, id) : putBack(id))}>
                    <option value="">Nobody yet</option>
                    {designers.filter(designer => hasMade(designer.id, `part ${id}`)).map(({ id: designer, name }) => <option key={designer} value={designer}>{name}</option>)}
                  </select>
                </label>
                {now?.newer && <button onClick={() => take(now.designer, id)}>Take {nameOf(now.designer)}’s newer one</button>}
              </div>
            );
          })}</fieldset>
          {chosen.length > 0 && <fieldset className="your-switches"><legend>Show work by</legend>{chosen.map(({ id, name }) => <label key={id}><input type="checkbox" checked={!isOff(id)} onChange={() => flip(id)} />{name}</label>)}</fieldset>}
        </>
      )}
    </section>
  );
}
