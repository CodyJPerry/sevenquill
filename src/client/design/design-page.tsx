import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { BlockKind } from '../../shared/mix/changes';
import { Brand } from '../quill';
import { loadToken, saveToken } from '../saved-work';
import { DesignConnection, type DesignState } from './connection';
import './design-page.css';
import { LineUp } from './line-up';
import { useMixing } from './mixing';
import { Swipe } from './swipe';
import { Wall } from './wall';
import { YourPage } from './your-page';

const PHONE = '(max-width: 700px)';
const usePhone = () => useSyncExternalStore(changed => {
  const query = matchMedia(PHONE);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
}, () => matchMedia(PHONE).matches);

/** Private windows can block storage. Then this browser comes back as someone new. */
const tokenFor = (pageId: string) => ({
  load: () => { try { return loadToken(localStorage, pageId); } catch { return null; } },
  save: (token: string) => { try { saveToken(localStorage, pageId, token); } catch { /* See above. */ } },
});

/** Compare every designer's page as they work, and build one page from the blocks you like. */
export function DesignPage({ pageId }: { pageId: string }) {
  const [connection] = useState(() => new DesignConnection({ socketAddress: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/designs/${pageId}/socket`, token: tokenFor(pageId) }));
  const state = useSyncExternalStore(connection.subscribe, connection.getState);
  const mixing = useMixing(pageId, connection, state);
  const [kind, setKind] = useState<BlockKind | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const landing = useRef<HTMLDivElement>(null);
  const isPhone = usePhone();

  useEffect(() => {
    const online = () => connection.retryNow();
    connection.start();
    window.addEventListener('online', online);
    return () => {
      window.removeEventListener('online', online);
      connection.stop();
    };
  }, [connection]);

  if (state.status === 'missing') {
    return <main className="message"><h1>This page doesn’t exist</h1><p>The link may be incomplete, or the page may have expired.</p><a className="go" href="/">Go to the start</a></main>;
  }
  const { team } = state;
  return (
    <div className="designs">
      <header className="bar"><h1><Brand /></h1><p role="status">{statusText(state)}</p></header>
      {team && mixing && (
        <main>
          <div className="asked"><h2>{team.request}</h2><p>These designers are AI. They were invented for this page.</p></div>
          <LineUp sheets={mixing.sheets} kind={kind} onChoose={chosen => { setKind(chosen); setOpen(null); }} />
          {isPhone ? <Swipe {...{ mixing, kind }} progress={team.progress} /> : (
            <div className="wall-and-page">
              <Wall {...{ mixing, kind, landing, open }} onOpen={setOpen} progress={team.progress} />
              <aside className="yours" aria-label="Your page"><YourPage mixing={mixing} landing={landing} /></aside>
            </div>
          )}
        </main>
      )}
    </div>
  );
}

function statusText({ status, loaded, team, pending }: DesignState): string {
  if (status === 'busy') return 'This page has as many viewers as it can take. It will keep trying to go live.';
  if (status === 'offline') return pending.length ? 'You’re offline. Your picks will be sent when you’re back.' : 'You’re offline. Trying to reconnect.';
  if (!loaded) return 'Opening the page…';
  if (!team) return 'Waiting for the designers.';
  const all = Object.values(team.progress);
  const finished = all.filter(progress => progress === 'done').length;
  const stopped = all.filter(progress => progress === 'stopped').length;
  return `${finished} of ${all.length} designers finished.${stopped ? ` ${stopped} stopped early.` : ''}`;
}
