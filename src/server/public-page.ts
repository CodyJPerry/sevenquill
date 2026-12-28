import { DurableObject } from 'cloudflare:workers';
import type { MadeApp } from '../shared/blueprint/made-app';
import type { PublicContent } from '../shared/messages';

const KEY = 'page', APP_KEY = 'app', SOURCE_KEY = 'source';

/** The published page. It is only ever given finished text, so it has no names, drafts or editing link to reveal. */
export class PublicPage extends DurableObject<Env> {
  // Methods, not arrow functions: only methods can be called from another room.
  publish(content: PublicContent) {
    return this.ctx.storage.put(KEY, content);
  }

  read() {
    return this.ctx.storage.get<PublicContent>(KEY);
  }

  /** `source` is the page it was mixed on. That page's link is its key, so it never leaves the server. */
  finish(app: MadeApp, source: string) {
    return this.ctx.storage.put({ [APP_KEY]: app, [SOURCE_KEY]: source });
  }

  app() {
    return this.ctx.storage.get<MadeApp>(APP_KEY);
  }

  source() {
    return this.ctx.storage.get<string>(SOURCE_KEY);
  }

  remove() {
    return this.ctx.storage.deleteAll();
  }
}
