import { useEffect, useRef, useState } from 'react';
import type { Doing } from '../../shared/blueprint/changes';
import type { FromFrame, Mix } from '../../shared/blueprint/frame-messages';
import { type App, SealedFrame } from './sealed-frame';

const FIRST_HEIGHT = 800;

/** A working app in its sealed frame, drawn at one width and shrunk to fit. */
export function AppFrame({ app, mix, width, title, resets, doing, onMessage }: { app: App; mix: Mix; width: number; title: string; /** Counts up each time the app should start over. */ resets: number; /** What its designer is doing, while they're still at it. */ doing?: Doing; onMessage: (message: FromFrame) => void }) {
  const box = useRef<HTMLDivElement>(null), element = useRef<HTMLIFrameElement>(null), sealed = useRef<SealedFrame | null>(null);
  const [height, setHeight] = useState(FIRST_HEIGHT), [room, setRoom] = useState(width);
  const scale = Math.min(1, room / width);
  const hear = useRef<(message: FromFrame) => void>(() => {});
  hear.current = message => {
    if (message.type === 'height') setHeight(message.height);
    if (message.type === 'go' && box.current) scrollTo({ top: box.current.getBoundingClientRect().top + scrollY + message.top * scale, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    onMessage(message);
  };
  useEffect(() => {
    const frame = new SealedFrame(element.current!, app, message => hear.current(message));
    sealed.current = frame;
    return () => frame.close();
  }, [app]);
  useEffect(() => sealed.current?.wear(mix), [app, mix]);
  useEffect(() => { if (doing) sealed.current?.show(doing); }, [doing]);
  useEffect(() => { if (resets) sealed.current?.reset(); }, [resets]);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setRoom(entry!.contentRect.width));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={box} className="app-frame" style={{ height: height * scale }}>
      <iframe ref={element} title={title} style={{ width, height, transform: `scale(${scale})`, marginLeft: Math.max(0, (room - width) / 2) }} />
    </div>
  );
}
