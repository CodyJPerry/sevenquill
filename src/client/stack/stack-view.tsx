import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { buildPage, type Page } from '../../shared/build-page';
import type { Author, UnsentChange } from '../../shared/changes';
import { linesShowing } from '../../shared/outcome';
import { describeReason } from '../describe';
import { useLayout } from '../layout';
import { badgeOf, capitalized, colorOf, count, roleOf, VELLUM, whose } from '../people';
import { Quill, PageIcon } from '../quill';
import { useMedia } from '../use-media';
import { clamp } from './pose';
import { SheetView } from './sheet-view';
import { contentOf, ORIGINAL_SHEET, peopleOn, SHARED_SHEET } from './sheets';
import { MOST_TURN, Stage, type StageSheet } from './stage';
import type { useStack } from './use-stack';

type Props = {
  controls: ReturnType<typeof useStack>;
  page: Page;
  changes: readonly UnsentChange[];
  authors: readonly Author[];
  me: Author | null;
  isLayerOn: (author: string) => boolean;
  /** Switches several people together. */
  onSwitch: (people: readonly string[]) => void;
  say: (message: string) => void;
  /** On the first screen the stack is all there is, so there's no flat page to go back to. */
  isSample?: boolean;
};

const TURN_KEY_STEP = 12;
const TURN_BUTTON_STEP = 16;

/** The page pulled apart into one sheet per person, with every action on buttons and keys as well as by hand. */
export function StackView({ controls, page, changes, authors, me, isLayerOn, onSwitch, say, isSample = false }: Props) {
  const stack = controls.stack!;
  const { sheets, groups, sharedIsOpen, front, isForward, isClosing } = stack;
  const { layout, isNarrow } = useLayout();
  const hasLittleMotion = useMedia('(prefers-reduced-motion: reduce)');
  const [angle, setAngle] = useState({ turn: isNarrow ? -20 : -32, tilt: 56 });
  const [hasOpened, setHasOpened] = useState(false);
  const isApart = hasOpened && !isClosing;
  const group = useRef<HTMLDivElement>(null);

  // The first picture is the flat page, exactly where it was. The sheets lift off from there.
  useEffect(() => {
    if (!isSample) group.current!.focus({ preventScroll: true });
    const frame = requestAnimationFrame(() => setHasOpened(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const slots = useMemo(() => buildPage(changes.filter(change => change.type !== 'remove')), [changes]);
  const showing = useMemo(() => linesShowing(changes, page), [changes, page]);
  const spoken = (sheet: string) => {
    if (sheet === ORIGINAL_SHEET) return 'the original page';
    if (sheet === SHARED_SHEET) return count(peopleOn(sheet, groups, sharedIsOpen).length, 'other');
    return `${whose(authors, sheet, me)} sheet`;
  };

  const stageSheets = useMemo(() => sheets.map((id): StageSheet => {
    const people = peopleOn(id, groups, sharedIsOpen);
    const author = authors.find(candidate => candidate.id === id);
    const content = id === ORIGINAL_SHEET ? null : contentOf(people, changes, page, showing);
    return {
      id,
      name: author ? (author.id === me?.id ? 'You' : author.name) : id === ORIGINAL_SHEET ? 'Original' : count(people.length, 'other'),
      role: author ? roleOf(author, me) : id === ORIGINAL_SHEET ? 'The page before anyone edited' : 'Sharing one sheet',
      badge: author ? badgeOf(author) : null,
      color: author ? colorOf(authors, id) : VELLUM,
      icon: author ? <Quill author={author} size={26} /> : <PageIcon size={26} />,
      isOn: id === ORIGINAL_SHEET || people.some(isLayerOn),
      spoken: spoken(id),
      isBlank: content?.isBlank ?? false,
      content: (
        <SheetView
          {...{ content, page, slots, showing, layout }}
          isFlat={!isApart}
          reasonFor={change => {
            const status = page.statuses.get(change.ref);
            return status ? describeReason(status, { changes, authors, me }) : isLayerOn(change.author) ? 'You switched this change off' : null;
          }}
          colorOf={person => colorOf(authors, person)}
        />
      ),
    };
  }), [sheets, groups, sharedIsOpen, authors, me, changes, page, slots, showing, layout, isApart, isLayerOn]);

  const heightOf = (from: Page) => from.order.reduce((sum, id) => sum + layout.heights[from.sections[id]!.kind], 0);
  const turnBy = (degrees: number) => setAngle(({ turn, tilt }) => ({ turn: clamp(turn + degrees, -MOST_TURN, MOST_TURN), tilt }));
  const choose = (wanted: number) => {
    let next = clamp(wanted, 0, sheets.length - 1);
    // The shared sheet can't be read on its own, so moving past it goes on to the next one.
    if (isForward && sheets[next] === SHARED_SHEET) next += next > front ? 1 : -1;
    if (!sheets[next]) return;
    controls.choose(next);
    say(`${capitalized(spoken(sheets[next]!))}, sheet ${next + 1} of ${sheets.length}.`);
  };
  const pick = (sheet: string) => {
    if (sheet === SHARED_SHEET) {
      controls.toggleShared();
      say(sharedIsOpen ? 'Showing whoever wrote most recently.' : 'Showing the earlier writers. Everyone else is on one sheet.');
    } else {
      controls.bringForward(sheet);
      say(`${capitalized(spoken(sheet))} is in front.`);
    }
    group.current!.focus({ preventScroll: true });
  };
  const putDown = () => {
    controls.putDown();
    say('Back in place.');
    group.current!.focus({ preventScroll: true });
  };
  const switchSheet = (sheet: string) => sheet !== ORIGINAL_SHEET && onSwitch(peopleOn(sheet, groups, sharedIsOpen));

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Escape') return isForward ? putDown() : isSample || controls.putBack();
    if (event.target !== group.current) return;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => (isForward ? choose(front - 1) : turnBy(-TURN_KEY_STEP)),
      ArrowRight: () => (isForward ? choose(front + 1) : turnBy(TURN_KEY_STEP)),
      ArrowUp: () => choose(front + 1),
      ArrowDown: () => choose(front - 1),
      Enter: () => (isForward ? putDown() : pick(sheets[front]!)),
      ' ': () => switchSheet(sheets[front]!),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };

  return (
    <div
      ref={group}
      className="stack"
      role="group"
      tabIndex={0}
      aria-label={`The page pulled apart, ${count(sheets.length, 'sheet')}. Up and down arrows choose a sheet, Enter brings it forward, Space switches it, Escape goes back.`}
      onKeyDown={onKeyDown}
    >
      <Stage
        sheets={stageSheets}
        sheet={{ width: layout.width, height: heightOf(slots) }}
        flatHeight={heightOf(page)}
        {...{ isApart, front, isForward, isNarrow, hasLittleMotion }}
        turn={angle.turn}
        tilt={angle.tilt}
        from={stack.from}
        onTurn={(turn, tilt) => setAngle({ turn, tilt })}
        onPick={pick}
        onPutDown={putDown}
        onSwitch={switchSheet}
        onFlat={() => isClosing && controls.close()}
      />
      <div className="bar-below">
        {isForward ? (
          <>
            <button type="button" className="ghost" aria-disabled={front === 0} onClick={() => choose(front - 1)}>Previous</button>
            <button type="button" className="ghost" aria-disabled={front === sheets.length - 1} onClick={() => choose(front + 1)}>Next</button>
            <button type="button" className="go" onClick={putDown}>Return the sheet</button>
          </>
        ) : (
          <>
            <button type="button" className="ghost" onClick={() => turnBy(-TURN_BUTTON_STEP)}>Turn left</button>
            <button type="button" className="ghost" onClick={() => turnBy(TURN_BUTTON_STEP)}>Turn right</button>
            {!isSample && <button type="button" className="go" onClick={controls.putBack}>Put it back<span className="wide-only">&nbsp;together</span></button>}
          </>
        )}
      </div>
    </div>
  );
}
