import { useEffect, useLayoutEffect, useRef, type ClipboardEvent, type CSSProperties, type KeyboardEvent } from 'react';
import type { Author } from '../shared/changes';
import { clip, toOneLine } from '../shared/fit-text';
import { pigmentOf } from './pigments';

type Props = {
  /** The line's key, used to find it on the page. */
  id: string;
  value: string;
  limit: number;
  name: string;
  credit: string;
  writer?: Author;
  /** Missing when the page can only be read. */
  onFinish?: (text: string) => void;
  /** The section left the page while this line was being written. */
  onCutOff: (text: string) => void;
  say: (message: string) => void;
};

/** One line of text, edited in place. React never touches the text while someone is typing in it. */
export function Line({ id, value, limit, name, credit, writer, onFinish, onCutOff, say }: Props) {
  const element = useRef<HTMLSpanElement>(null);
  const textBefore = useRef('');
  const lastLength = useRef(0);
  const isTyping = useRef(false);
  const latest = useRef({ limit, name, onCutOff, say });
  useLayoutEffect(() => void (latest.current = { limit, name, onCutOff, say }));

  useLayoutEffect(() => {
    const line = element.current!;
    if (!isTyping.current && line.textContent !== value) line.textContent = value;
  });

  // Someone else can remove the section mid-word. The words are handed over instead of vanishing with it.
  useLayoutEffect(() => {
    const line = element.current!;
    return () => {
      const text = toOneLine(line.textContent!).trim();
      if (!isTyping.current || !text || text === textBefore.current) return;
      isTyping.current = false;
      const { onCutOff: handOver } = latest.current;
      queueMicrotask(() => handOver(text));
    };
  }, []);

  // React has no matching event for this one, so it is added directly.
  useEffect(() => {
    const line = element.current!;
    const stopAtLimit = (event: InputEvent) => {
      if (event.inputType === 'insertParagraph' || event.inputType === 'insertLineBreak') {
        event.preventDefault();
        line.blur();
        return;
      }
      if (event.isComposing || !event.data) return;
      const { limit: most, name: which, say: announce } = latest.current;
      if (line.textContent!.length - selectedLength() + event.data.length <= most) return;
      event.preventDefault();
      announce(`${which}: that’s the most this line can hold, ${most} characters.`);
    };
    line.addEventListener('beforeinput', stopAtLimit);
    return () => line.removeEventListener('beforeinput', stopAtLimit);
  }, []);

  const sayShortened = () => say(`${name}: shortened to fit. This line holds ${limit} characters.`);

  const onPaste = (event: ClipboardEvent) => {
    event.preventDefault();
    const pasted = toOneLine(event.clipboardData.getData('text/plain'));
    const room = limit - (element.current!.textContent!.length - selectedLength());
    const fitting = clip(pasted, room);
    // The old command is the one way to insert text that Undo still understands.
    if (fitting) document.execCommand('insertText', false, fitting);
    if (fitting !== pasted) sayShortened();
  };

  /** Catches what can't be stopped beforehand: phone keyboards, suggestions and dropped text. */
  const trimGrowth = () => {
    const line = element.current!;
    const most = Math.max(limit, lastLength.current);
    if (line.textContent!.length > most) {
      line.textContent = clip(line.textContent!, most);
      getSelection()?.selectAllChildren(line);
      getSelection()?.collapseToEnd();
      sayShortened();
    }
    lastLength.current = line.textContent!.length;
  };

  const start = () => {
    isTyping.current = true;
    textBefore.current = element.current!.textContent!;
    lastLength.current = textBefore.current.length;
  };
  const finish = () => {
    isTyping.current = false;
    const text = toOneLine(element.current!.textContent!).trim();
    // Untouched or emptied: show whatever the page says now, which may have changed while the line was open.
    element.current!.textContent = value;
    if (text && text !== textBefore.current) onFinish?.(text);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      element.current!.textContent = textBefore.current;
      element.current!.blur();
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      element.current!.blur();
    }
  };

  return (
    <span
      ref={element}
      data-line={id}
      className={`line ${writer ? 'changed' : ''}`}
      style={writer ? ({ '--author': pigmentOf(writer).color } as CSSProperties) : undefined}
      {...(onFinish && {
        contentEditable: 'plaintext-only',
        suppressContentEditableWarning: true,
        role: 'textbox',
        'aria-label': name,
        'aria-description': credit,
        tabIndex: 0,
        spellCheck: false,
        onFocus: start,
        onBlur: finish,
        onKeyDown,
        onPaste,
        onInput: event => void ((event.nativeEvent as InputEvent).isComposing || trimGrowth()),
        onCompositionEnd: trimGrowth,
      })}
    />
  );
}

const selectedLength = () => getSelection()?.toString().length ?? 0;
