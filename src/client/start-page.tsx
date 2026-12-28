import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { buildPage } from '../shared/build-page';
import type { Author, UnsentChange } from '../shared/changes';
import { LIMITS } from '../shared/limits';
import { ALL_ON, isSwitchedOn, switchPeople } from '../shared/switches';
import { FinishedPage } from './finished-page';
import { useLayout } from './layout';
import { nameOf } from './people';
import { Brand } from './quill';
import { saveFirstName } from './saved-work';
import { StackView } from './stack/stack-view';
import { useStack } from './stack/use-stack';

type Sample = { authors: Author[]; changes: UnsentChange[] };

/** Third to join, after the two recordings, so the blank sheet keeps its color once the page exists. */
const VISITOR: Author = { id: 'visitor', name: 'You', pigment: 2, role: 'person' };

/** The first screen: a sample page already pulled apart. Nothing is created until someone starts writing. */
export function StartPage() {
  const [sample, setSample] = useState<Sample | null>(null);
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    // Without the sample, the headline and the button still work.
    fetch('/api/sample').then(response => (response.ok ? response.json() : null)).then(setSample, () => null);
  }, []);

  const start = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name')).trim() || 'Guest';
    setStarting(true);
    setProblem(null);
    try {
      const response = await fetch('/api/pages?recorded', { method: 'POST' });
      const answer = (await response.json().catch(() => ({}))) as { pageId?: string; reason?: string };
      if (!answer.pageId) throw new Error(answer.reason);
      saveFirstName(answer.pageId, name);
      location.assign(`/p/${answer.pageId}`);
    } catch (error) {
      setStarting(false);
      const isOurs = error instanceof Error && !(error instanceof TypeError) && error.message;
      setProblem(isOurs || 'Your page couldn’t be started. Check your connection and try again.');
    }
  };

  return (
    <div className="app">
      <header className="bar"><h1><Brand /></h1></header>
      <main className="first">
        <div className="hello">
          <h2>Sam and Claude have written on this page. The blank sheet is yours.</h2>
          <p>Everyone’s work stays on its own sheet, so any of it can come off later. Try a switch.</p>
          <form onSubmit={start}>
            <input name="name" aria-label="Your name (optional)" placeholder="Your name (optional)" maxLength={LIMITS.nameLength} autoComplete="nickname" />
            <button className="go" disabled={starting}>{starting ? 'Starting…' : 'Start writing'}</button>
          </form>
          {problem && <p role="alert">{problem}</p>}
          <small>Sam and Claude are recordings, so you can’t interrupt anyone. Claude is an AI agent.</small>
        </div>
        {sample && <SampleStack {...sample} />}
      </main>
    </div>
  );
}

function SampleStack({ authors: performers, changes }: Sample) {
  const authors = useMemo(() => [...performers, VISITOR], [performers]);
  const [switches, setSwitches] = useState(ALL_ON);
  const [said, setSaid] = useState('');
  const controls = useStack();
  const { isNarrow } = useLayout();
  const page = useMemo(() => buildPage(changes, isSwitchedOn(switches)), [changes, switches]);
  useEffect(() => controls.pullApart(new DOMRect(0, 0, innerWidth / 2, innerHeight), authors, changes, VISITOR.id), []);

  const isLayerOn = useCallback((author: string) => !switches.authorsOff.includes(author), [switches]);
  const onSwitch = (people: readonly string[]) => {
    const isHiding = people.some(isLayerOn);
    setSwitches(switchPeople(switches, people, !isHiding));
    const who = people[0] === VISITOR.id ? 'Your sheet' : `${nameOf(authors, people[0]!)}’s work`;
    setSaid(`${who} is ${isHiding ? 'off the page. Nothing is deleted.' : 'back on the page.'}`);
  };

  if (!controls.stack) return null;
  return (
    <div className="sample">
      <StackView controls={controls} {...{ page, changes, authors, isLayerOn, onSwitch }} me={VISITOR} say={setSaid} isSample />
      <div className="now">
        <FinishedPage sections={page.order.map(id => page.sections[id]!)} width={isNarrow ? 84 : 110} label="The finished page as you have it now" />
        <p><b>The page now</b><span role="status">{said || 'Everything is showing.'}</span></p>
      </div>
    </div>
  );
}
