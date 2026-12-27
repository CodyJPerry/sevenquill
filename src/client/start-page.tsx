import { useState } from 'react';

export function StartPage() {
  const [starting, setStarting] = useState(false);
  const [failed, setFailed] = useState(false);

  const start = async () => {
    setStarting(true);
    setFailed(false);
    try {
      const response = await fetch('/api/pages', { method: 'POST' });
      if (!response.ok) throw new Error(`Creating a page failed with status ${response.status}`);
      const { pageId } = (await response.json()) as { pageId: string };
      location.assign(`/p/${pageId}`);
    } catch {
      setStarting(false);
      setFailed(true);
    }
  };

  return (
    <main className="message">
      <strong className="brand">Sevenquill</strong>
      <h1>Edit a page together</h1>
      <p>Start a page, then share its link. Anyone with the link can edit.</p>
      <button className="go" disabled={starting} onClick={start}>{starting ? 'Starting…' : 'Start a page'}</button>
      {failed && <p role="alert">The page couldn’t be started. Check your connection and try again.</p>}
    </main>
  );
}
