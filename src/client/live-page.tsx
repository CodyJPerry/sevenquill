import { useCallback, useEffect, useState } from 'react';
import type { PublicContent } from '../shared/messages';
import { FinishedPage } from './finished-page';
import { Brand } from './quill';

const WIDEST = 1040;

/** What visitors see. It's given finished text and nothing else, so it can't show a name, a draft or a way to edit. */
export function LivePage({ publicId }: { publicId: string }) {
  const [content, setContent] = useState<PublicContent | 'loading' | 'missing' | 'failed'>('loading');
  const [width, setWidth] = useState(document.documentElement.clientWidth);

  const load = useCallback(async () => {
    setContent('loading');
    try {
      const response = await fetch(`/api/live/${publicId}`);
      if (response.status === 404) return setContent('missing');
      if (!response.ok) throw new Error(`Status ${response.status}`);
      const loaded = (await response.json()) as PublicContent;
      document.title = loaded.sections[0]!.fields.title!;
      setContent(loaded);
    } catch {
      setContent('failed');
    }
  }, [publicId]);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    const measure = () => setWidth(document.documentElement.clientWidth);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [content]);

  if (content === 'loading') return <main className="message"><p role="status">Opening the page…</p></main>;
  if (content === 'missing') return <main className="message"><Brand /><h1>Nothing is published here</h1><p>Check that you have the whole link. Pages are deleted after 30 days without a change.</p></main>;
  if (content === 'failed') return <main className="message"><Brand /><h1>The page couldn’t be opened</h1><p>Check your connection and try again.</p><button className="go" onClick={load}>Try again</button></main>;
  return (
    <main className="live">
      <FinishedPage sections={content.sections.map((section, index) => ({ ...section, id: String(index) }))} width={Math.min(width, WIDEST)} />
    </main>
  );
}
