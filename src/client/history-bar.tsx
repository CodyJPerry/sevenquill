import { useMemo } from 'react';
import type { Author, Change } from '../shared/changes';
import { describeChange } from './describe';
import { useLayout } from './layout';
import { colorOf, nameOf } from './people';
import { ticksFor, type useHistory } from './use-history';

type Props = { stored: readonly Change[]; authors: readonly Author[]; me: Author | null; history: ReturnType<typeof useHistory>; onPullApart: () => void };

export function HistoryBar({ stored, authors, me, history, onPullApart }: Props) {
  const { past, isPlaying } = history;
  const { isNarrow } = useLayout();
  const total = stored.length;
  const position = past ?? total;
  const ticks = useMemo(() => ticksFor(stored, isNarrow ? 18 : 48), [stored, isNarrow]);
  const last = stored[position - 1];
  const spokenPosition = past === null ? 'Now' : last ? `Change ${past} of ${total}: ${last.author === me?.id ? 'You' : nameOf(authors, last.author)}, ${describeChange(last, stored)}` : 'Before any changes';
  return (
    <div className="bar-below">
      <button type="button" className="ghost" aria-disabled={!total} onClick={() => total && (isPlaying ? history.pause() : history.play())}>{isPlaying ? 'Pause' : 'Replay'}</button>
      <div className="track">
        <div aria-hidden="true">{ticks.map(({ at, author }) => <i key={at} className={at <= position ? 'past' : ''} style={{ left: `${(at / total) * 100}%`, background: colorOf(authors, author) }} />)}</div>
        <input type="range" aria-label="History" min={0} max={Math.max(1, total)} disabled={!total} value={total ? position : 1} aria-valuetext={spokenPosition} onChange={event => history.goTo(Number(event.target.value))} />
      </div>
      {past === null ? <button type="button" className="go" onClick={onPullApart}>Pull it apart</button> : <button type="button" className="go" onClick={history.backToNow}>Back to now</button>}
    </div>
  );
}
