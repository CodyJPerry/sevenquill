import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { Doing } from '../../shared/blueprint/changes';
import type { FromFrame, Mix, Place } from '../../shared/blueprint/frame-messages';
import { type App, SealedFrame } from './sealed-frame';
import type { SharedUse } from './shared-use';

const FIRST_HEIGHT = 800;

type AppFrameProps = {
  app: App;
  mix: Mix;
  width: number;
  title: string;
  /** Counts up each time the app should start over. */
  resets?: number;
  /** What its designer is doing, while they're still at it. */
  doing?: Doing;
  /** Keeps this in step with every other version of the same app. */
  use?: SharedUse;
  /** Draws something over each part, outside the frame. While it does, the app itself can't be used. */
  over?: (part: string) => ReactNode;
  /** Draws something small at each part's top right corner. The app around it can still be used. */
  pins?: (part: string) => ReactNode;
  /** Outlines one part. The app can still be used. */
  marked?: string | null;
  /** Keeps whatever is being drawn in view, when there's more of the design than room for it. */
  isFollowing?: boolean;
  onMessage?: (message: FromFrame) => void;
};

/** A working app in its sealed frame, drawn at one width and shrunk to fit. */
export function AppFrame({ app, mix, width, title, resets = 0, doing, use, over, pins, marked, isFollowing = false, onMessage }: AppFrameProps) {
  const box = useRef<HTMLDivElement>(null), element = useRef<HTMLIFrameElement>(null), sealed = useRef<SealedFrame | null>(null);
  const [height, setHeight] = useState(FIRST_HEIGHT), [room, setRoom] = useState(width), [places, setPlaces] = useState<Place[]>([]);
  const scale = Math.min(1, room / width), left = Math.max(0, (room - width) / 2);
  const hear = useRef<(message: FromFrame) => void>(() => {});
  hear.current = message => {
    if (message.type === 'height') setHeight(message.height);
    if (message.type === 'go' && box.current) {
      const scroller = box.current.closest('[data-scroller]') ?? document.documentElement;
      const start = scroller === document.documentElement ? 0 : scroller.getBoundingClientRect().top;
      scroller.scrollTo({ top: box.current.getBoundingClientRect().top - start + scroller.scrollTop + message.top * scale, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    if (message.type === 'places') setPlaces(message.places);
    if (message.type === 'state' && sealed.current) use?.heard(sealed.current, message.state);
    if (message.type === 'typed' && sealed.current) use?.heardTyping(sealed.current, message.part, message.fields);
    onMessage?.(message);
  };
  useEffect(() => {
    const frame = new SealedFrame(element.current!, app, message => hear.current(message));
    sealed.current = frame;
    use?.add(frame);
    return () => { use?.remove(frame); frame.close(); };
  }, [app, use]);
  useEffect(() => sealed.current?.wear(mix), [app, mix]);
  useEffect(() => { if (doing) sealed.current?.show(doing); }, [doing]);
  useEffect(() => { if (resets) sealed.current?.reset(); }, [resets]);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setRoom(entry!.contentRect.width));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  const drawn = isFollowing && doing?.step === 'drawing' ? places.find(({ part }) => part === doing.part) : undefined;
  const view = box.current?.parentElement?.clientHeight ?? 0;
  const middle = drawn ? (drawn.y + drawn.height / 2) * scale - view / 2 : 0;
  const shift = Math.round(Math.max(0, Math.min(middle, height * scale - view)));
  return (
    <div ref={box} className="app-frame" style={{ height: height * scale, transform: shift ? `translateY(${-shift}px)` : undefined }}>
      <iframe ref={element} title={title} inert={over !== undefined} style={{ width, height, transform: `scale(${scale})`, marginLeft: left }} />
      {places.filter(({ part }) => part === marked).map(({ part, x, y, width: wide, height: tall }) => <div key={part} className="app-mark" style={{ left: left + x * scale, top: y * scale, width: wide * scale, height: tall * scale }} />)}
      {pins && places.map(({ part, x, y, width: wide }) => <div key={part} className="app-pin" style={{ left: left + (x + wide) * scale, top: y * scale }}>{pins(part)}</div>)}
      {over && places.map(({ part, x, y, width: wide, height: tall }) => <div key={part} className="app-over" style={{ left: left + x * scale, top: y * scale, width: wide * scale, height: tall * scale }}>{over(part)}</div>)}
    </div>
  );
}
