import { DurableObject } from 'cloudflare:workers';
import type { PublicContent } from '../shared/messages';

const KEY = 'page';

/** The published page. It is only ever given finished text, so it has no names, drafts or editing link to reveal. */
export class PublicPage extends DurableObject<Env> {
  // Methods, not arrow functions: only methods can be called from another room.
  publish(content: PublicContent) {
    return this.ctx.storage.put(KEY, content);
  }

  read() {
    return this.ctx.storage.get<PublicContent>(KEY);
  }

  remove() {
    return this.ctx.storage.deleteAll();
  }
}
