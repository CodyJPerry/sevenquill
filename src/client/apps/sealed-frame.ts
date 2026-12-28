import type { Blueprint } from '../../shared/blueprint/blueprint';
import type { FontName } from '../../shared/blueprint/design';
import type { Doing } from '../../shared/blueprint/changes';
import { type AppState, type FromFrame, type Mix, readFromFrame, type ToFrame } from '../../shared/blueprint/frame-messages';
import { fontFiles } from './app-fonts';

export type App = { blueprint: Blueprint; program: string };

/** This page's side of one sealed frame. */
export class SealedFrame {
  private isReady = false;
  private mix: Mix | null = null;
  private state: AppState | null = null;
  private readonly fonts = new Set<FontName>();

  constructor(private readonly frame: HTMLIFrameElement, private readonly app: App, private readonly hear: (message: FromFrame) => void) {
    addEventListener('message', this.listen);
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.src = '/frame';
  }

  wear(mix: Mix) { this.mix = mix; if (this.isReady) this.sendMix(mix); }
  /** Moves the app to where it is somewhere else. */
  setState(state: AppState) { if (state === this.state) return; this.state = state; if (this.isReady) this.send({ type: 'state', state }); }
  /** False if the frame isn't ready to start over yet. */
  reset(): boolean { if (!this.isReady) return false; this.state = null; this.send({ type: 'reset' }); return true; }
  /** Only the latest matters, so nothing is kept for a frame that isn't ready. */
  show(doing: Doing) { if (this.isReady) this.send({ type: 'doing', part: doing.part, step: doing.step, text: doing.text }); }
  close() { removeEventListener('message', this.listen); }

  /** The frame has no address of its own to name, so this goes to whatever is in it. Nothing private is ever sent. */
  private send(message: ToFrame) { this.frame.contentWindow?.postMessage(message, '*'); }
  private sendMix(mix: Mix) {
    this.send({ type: 'mix', mix });
    for (const name of [mix.look.display, mix.look.text]) {
      if (this.fonts.has(name)) continue;
      this.fonts.add(name);
      void fontFiles(name).then(files => { for (const { weight, file } of files) this.send({ type: 'font', name, weight, file }); });
    }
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
    }
    if (message.type === 'state') this.state = message.state;
    this.hear(message);
  };
}
