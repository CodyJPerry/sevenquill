import type { Blueprint } from '../../shared/blueprint/blueprint';
import type { FontName } from '../../shared/blueprint/design';
import type { Doing } from '../../shared/blueprint/changes';
import { type AppState, type FromFrame, type Mix, readFromFrame, type ToFrame, type Typed } from '../../shared/blueprint/frame-messages';
import { fontFiles } from './app-fonts';

export type App = { blueprint: Blueprint; program: string };

/** This page's side of one sealed frame. */
export class SealedFrame {
  private isReady = false;
  private mix: Mix | null = null;
  private state: AppState | null = null;
  private readonly typed = new Map<string, Typed>();
  private readonly fonts = new Map<FontName, Promise<void>>();
  private turn = 0;

  constructor(private readonly frame: HTMLIFrameElement, private readonly app: App, private readonly hear: (message: FromFrame) => void) {
    addEventListener('message', this.listen);
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.src = '/frame';
  }

  wear(mix: Mix) { this.mix = mix; if (this.isReady) this.sendMix(mix); }
  /** Moves the app to where it is somewhere else. */
  setState(state: AppState) { if (state === this.state) return; this.state = state; if (this.isReady) this.send({ type: 'state', state }); }
  /** Words typed into another version of this app, but not sent. */
  setTyped(part: string, fields: Typed) { this.typed.set(part, fields); if (this.isReady) this.send({ type: 'typed', part, fields }); }
  /** False if the frame isn't ready yet. Then it only forgets where it was, so it begins at the start. */
  reset(): boolean { this.state = null; if (this.isReady) this.send({ type: 'reset' }); return this.isReady; }
  /** Only the latest matters, so nothing is kept for a frame that isn't ready. */
  show(doing: Doing) { if (this.isReady) this.send({ type: 'doing', part: doing.part, step: doing.step, text: doing.text }); }
  close() { removeEventListener('message', this.listen); }

  /** The frame has no address of its own to name, so this goes to whatever is in it. Nothing private is ever sent. */
  private send(message: ToFrame) { this.frame.contentWindow?.postMessage(message, '*'); }
  private sendMix(mix: Mix) {
    this.send({ type: 'mix', mix });
    const turn = ++this.turn;
    void Promise.all([mix.look.display, mix.look.text].map(name => this.sendFont(name))).then(() => { if (turn === this.turn) this.send({ type: 'settle' }); });
  }
  private sendFont(name: FontName): Promise<void> {
    const sent = this.fonts.get(name) ?? fontFiles(name).then(files => { for (const { weight, file } of files) this.send({ type: 'font', name, weight, file }); });
    this.fonts.set(name, sent);
    return sent;
  }
  private readonly listen = ({ source, data }: MessageEvent) => {
    if (!source || source !== this.frame.contentWindow) return;
    const message = readFromFrame(data);
    if (!message) return;
    if (message.type === 'ready') {
      this.isReady = true;
      this.fonts.clear();
      this.send({ type: 'open', ...this.app });
      if (this.mix) this.sendMix(this.mix);
      if (this.state !== null) this.send({ type: 'state', state: this.state });
      for (const [part, fields] of this.typed) this.send({ type: 'typed', part, fields });
    }
    if (message.type === 'state') this.state = message.state;
    if (message.type === 'typed') this.typed.set(message.part, message.fields);
    this.hear(message);
  };
}
