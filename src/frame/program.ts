import type { AppState } from '../shared/blueprint/frame-messages';
import { LIMITS } from '../shared/limits';

/**
 * Runs the planner's program in a worker, which has no page to touch.
 * The frame's security rules follow it there, so it can't contact anything either. If it stops answering, the worker is thrown away.
 */
const PRELUDE = `(load => {
  const send = self.postMessage.bind(self), listen = self.addEventListener.bind(self), read = JSON.parse, write = JSON.stringify, owns = Object.hasOwn;
  for (const name of ['postMessage', 'fetch', 'XMLHttpRequest', 'WebSocket', 'WebTransport', 'EventSource', 'importScripts', 'Worker', 'BroadcastChannel', 'indexedDB', 'caches', 'navigator']) { try { Object.defineProperty(self, name, { value: undefined }); } catch {} }
  const { start, show, act } = load();
  listen('message', ({ data: { id, state, action, value } }) => {
    try {
      const next = state === null ? read(write(start)) : read(state);
      if (action !== null) { if (!owns(act, action)) throw new Error('There is no action called ' + action); act[action](next, value); }
      const after = write(next), shown = write(show(next));
      if (after.length + shown.length > ${LIMITS.app.stateLength}) throw new Error('It made too much data');
      send({ id, state: after, shown });
    } catch (error) { send({ id, failed: String(error && error.message).slice(0, 200) }); }
  });
  send({ id: 0 });
})`;
const START_ID = 0;

type Step = { state: AppState | null; action: string | null; value: string | Record<string, string> };
export type Outcome = { state: AppState; shown: unknown } | { failed: string } | { stopped: true };
type Reply = { id?: unknown; state?: unknown; shown?: unknown; failed?: unknown };

export class Program {
  private readonly address: string;
  private worker: Worker | null = null;
  private lastId = START_ID;
  /** One step at a time, so two quick presses can't start from the same state. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(code: string) {
    this.address = URL.createObjectURL(new Blob([`${PRELUDE}(() => {${code}\n;return { start, show, act }; });`], { type: 'text/javascript' }));
  }

  run(step: () => Step): Promise<Outcome> {
    const outcome = this.queue.then(() => this.answer(step()));
    this.queue = outcome.catch(() => undefined);
    return outcome;
  }

  private async answer(step: Step): Promise<Outcome> {
    if (!this.worker) {
      this.worker = new Worker(this.address);
      const begun = await this.wait(START_ID, LIMITS.app.startMs);
      if ('failed' in begun || 'stopped' in begun) { this.stop(); return begun; }
    }
    const id = ++this.lastId;
    this.worker.postMessage({ id, ...step });
    const outcome = await this.wait(id, LIMITS.app.answerMs);
    if ('stopped' in outcome) this.stop();
    return outcome;
  }

  /** The next message has to be the answer. A program that says anything else is treated as stuck. */
  private wait(id: number, limit: number): Promise<Outcome> {
    const worker = this.worker!;
    return new Promise(resolve => {
      const finish = (outcome: Outcome) => { clearTimeout(timer); worker.onmessage = worker.onerror = null; resolve(outcome); };
      const timer = setTimeout(() => finish({ stopped: true }), limit);
      worker.onerror = event => { event.preventDefault(); finish({ failed: event.message || 'It couldn’t start' }); };
      worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (typeof data !== 'object' || data === null || data.id !== id) return finish({ stopped: true });
        if (typeof data.failed === 'string') return finish({ failed: data.failed });
        if (id === START_ID) return finish({ state: '', shown: null });
        if (typeof data.state !== 'string' || typeof data.shown !== 'string') return finish({ stopped: true });
        finish({ state: data.state, shown: JSON.parse(data.shown) });
      };
    });
  }

  private stop() { this.worker?.terminate(); this.worker = null; }
}
