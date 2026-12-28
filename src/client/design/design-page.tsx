import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { beliefOf, type Designer, type Progress } from '../../shared/mix/designers';
import { type DesignerSheet, designerSheets } from '../../shared/mix/sheet';
import { BlockView } from '../blocks/block-view';
import { PALETTES } from '../blocks/looks';
import { Brand } from '../quill';
import { DesignConnection, type DesignState } from './connection';
import './design-page.css';

const PROGRESS: Record<Progress, string> = { waiting: 'Waiting to start', working: 'Working', done: 'Finished', stopped: 'Stopped early' };

/** Every designer's page, side by side, filling up as they work. */
export function DesignPage({ pageId }: { pageId: string }) {
  const [connection] = useState(() => new DesignConnection({ socketAddress: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/designs/${pageId}/socket` }));
  const state = useSyncExternalStore(connection.subscribe, connection.getState);
  const sheets = useMemo(() => designerSheets(state.changes), [state.changes]);

  useEffect(() => {
    const online = () => connection.retryNow();
    connection.start();
    window.addEventListener('online', online);
    return () => {
      window.removeEventListener('online', online);
      connection.stop();
    };
  }, [connection]);

  const { team } = state;
  if (state.status === 'missing') {
    return <main className="message"><h1>This page doesn’t exist</h1><p>The link may be incomplete, or the page may have expired.</p><a className="go" href="/">Go to the start</a></main>;
  }
  return (
    <div className="app designs">
      <header className="bar"><h1><Brand /></h1><p role="status">{statusText(state)}</p></header>
      <main>
        {team && <div className="request"><h2>{team.request}</h2><p>These designers are AI. They were invented for this page.</p></div>}
        {/* It scrolls sideways, so the keyboard needs a way in. */}
        {team && <ul className="sheets" tabIndex={0} aria-label="Designers’ pages">{team.designers.map(designer => <Sheet key={designer.id} designer={designer} progress={team.progress[designer.id]!} sheet={sheets[designer.id]} seed={`${designer.name} ${team.request}`} />)}</ul>}
      </main>
    </div>
  );
}

function statusText({ status, loaded, team }: DesignState): string {
  if (status === 'busy') return 'This page has as many viewers as it can take. It will keep trying to go live.';
  if (status === 'offline') return 'You’re offline. Trying to reconnect.';
  if (!loaded) return 'Opening the page…';
  if (!team) return 'Waiting for the designers.';
  const all = Object.values(team.progress);
  const finished = all.filter(progress => progress === 'done').length;
  const stopped = all.filter(progress => progress === 'stopped').length;
  return `${finished} of ${all.length} designers finished.${stopped ? ` ${stopped} stopped early.` : ''}`;
}

function Sheet({ designer, progress, sheet, seed }: { designer: Designer; progress: Progress; sheet: DesignerSheet | undefined; seed: string }) {
  const { look = null, blocks = [] } = sheet ?? {};
  return (
    <li>
      <div className="about">
        <h3>{look && <i style={{ background: PALETTES[look.palette]!.main }} />}{designer.name}<span className={progress}>{PROGRESS[progress]}</span></h3>
        <p><b>{designer.style}</b></p>
        <p>{beliefOf(designer)}</p>
      </div>
      <article aria-label={`${designer.name}’s page`}>
        {look && blocks.length > 0
          ? <div className="mini">{blocks.map(({ ref, kind, layout, words }) => <BlockView key={ref} {...{ kind, layout, words, look, seed }} />)}</div>
          : <p className="empty">{progress === 'stopped' ? 'Nothing was finished.' : 'Nothing here yet.'}</p>}
      </article>
    </li>
  );
}
