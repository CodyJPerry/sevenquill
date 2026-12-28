import { type Ref, useMemo } from 'react';
import type { AppPlan } from '../../shared/blueprint/changes';
import type { Mix } from '../../shared/blueprint/frame-messages';
import { AppFrame } from './app-frame';
import { type AppMixing, WORN } from './app-mixing';
import type { SharedUse } from './shared-use';

type YourAppProps = { plan: AppPlan; mixing: AppMixing; use: SharedUse; width: number; landing: Ref<HTMLDivElement>; onOpen: () => void };

/** The app everyone on the page is building, working the whole time, with who made each part. */
export function YourApp({ plan, mixing, use, width, landing, onOpen }: YourAppProps) {
  const { mix, blueprint, designers, chosen, hasMade, nameOf, isOff, take, putBack, wear, flip, said } = mixing;
  const { look, shell, parts, picked, wornFrom } = mix;
  const count = Object.keys(picked).length, all = blueprint.parts.length;
  // It always keeps a place for a part nobody has picked, so the app never closes up around a hole.
  const worn = useMemo((): Mix | null => (look && Object.keys(parts).length ? { look, shell, parts, isBuilding: true } : null), [look, shell, parts]);

  return (
    <section className="your-app" aria-label="Your app" role="complementary">
      <header>
        <h2>Your app</h2>
        <p>{count ? `${count} of ${all} parts` : 'Nothing yet'}</p>
        <button className="go" disabled={!worn} onClick={onOpen}>Open your app</button>
      </header>
      <p className="your-said" role="status">{said}</p>
      <div ref={landing} className="your-stage" style={look ? { background: look.paper } : undefined}>
        {worn ? <div inert><AppFrame app={plan} mix={worn} width={width} title={`Your ${blueprint.name}`} use={use} /></div>
          : <p>{count ? 'Your app has no colors or type while those designers are off.' : 'Open a design and take a part you like. It lands here, still working. Mix as many designers as you want.'}</p>}
      </div>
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
    </section>
  );
}
