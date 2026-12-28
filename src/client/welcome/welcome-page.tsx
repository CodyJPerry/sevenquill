import { useEffect, useState } from 'react';
import { loadSaved, type SavedBuild } from '../../shared/saved-builds';
import { Brand } from '../quill';
import { Ideas } from './ideas';
import { Opening } from './opening';
import './welcome.css';

/** The first screen. It shows what Sevenquill does with apps designed earlier, and nothing is stored until someone makes a copy. */
export function WelcomePage() {
  const [build, setBuild] = useState<SavedBuild | null>(null), [hasFailed, setFailed] = useState(false);
  useEffect(() => { loadSaved('headroom').then(setBuild, () => setFailed(true)); }, []);
  if (hasFailed) return <main className="message"><h1>Sevenquill didn’t finish loading</h1><p>Check your connection, then reload.</p><button className="go" onClick={() => location.reload()}>Reload</button></main>;
  if (!build) return <main className="message" aria-busy="true"><h1><Brand /></h1><p>Bringing in the designers</p></main>;
  return <main className="welcome"><Opening build={build} /><Ideas /></main>;
}
