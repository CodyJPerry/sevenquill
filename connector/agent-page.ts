import { lineName, sectionName } from '../src/client/names';
import type { BrowserStorage } from '../src/client/saved-work';
import { PageConnection, type PageState } from '../src/client/sync';
import { aboveSpotBelow, buildPage, fieldKey } from '../src/shared/build-page';
import type { ChangeDraft } from '../src/shared/changes';
import { lineLength } from '../src/shared/limits';
import { fieldsOf } from '../src/shared/page';

const ANSWER_WITHIN_MS = 15_000;
/** Long enough for people watching to see which line is about to change. */
const SHOWN_BEFORE_EDIT_MS = 700;

type Options = { pageId: string; socketAddress: string; storage: BrowserStorage; name: string };

/** One AI agent on one page. It edits through the same connection, checks and limits as a person. */
export class AgentPage {
  private readonly connection: PageConnection;

  constructor(private readonly options: Options) {
    this.connection = new PageConnection(options);
    this.connection.start();
  }

  stop() {
    this.connection.stop();
  }

  /** The page with every sheet switched on. Switches are personal, so an agent has none. */
  async read(): Promise<string> {
    const { stored, authors, me, writing } = await this.joined();
    const page = buildPage(stored);
    const nameById = new Map(authors.map(({ id, name }) => [id, id === me!.id ? `${name} (you)` : name]));
    return JSON.stringify({
      you: me!.name,
      sections: page.order.map(id => {
        const { kind, fields } = page.sections[id]!;
        return {
          section: id,
          name: sectionName(page, id),
          ...(kind === 'header' && { scene: fields.scene }),
          lines: fieldsOf(kind).filter(field => field !== 'scene').map(field => {
            const writer = page.writtenBy[fieldKey(id, field)];
            const writingNow = Object.entries(writing).filter(([, line]) => line.section === id && line.field === field).map(([author]) => nameById.get(author));
            return {
              field,
              name: lineName(page, id, field),
              text: fields[field],
              writtenBy: writer === undefined ? 'the original page' : nameById.get(writer),
              longestText: lineLength(kind, field),
              ...(writingNow.length && { beingWrittenBy: writingNow }),
            };
          }),
        };
      }),
    }, null, 1);
  }

  async editLine(section: string, field: string, text: string): Promise<string> {
    const { stored, writing, authors } = await this.joined();
    const page = buildPage(stored);
    const place = page.sections[section];
    if (!place) throw new Error('That section isn’t on the page. Read the page again.');
    if (!fieldsOf(place.kind).includes(field)) throw new Error('That line doesn’t exist. Read the page again.');
    const other = Object.entries(writing).find(([, line]) => line.section === section && line.field === field);
    if (other) throw new Error(`${authors.find(({ id }) => id === other[0])?.name ?? 'Someone'} is writing in that line right now. Leave it, or try again later.`);
    this.connection.setWriting({ section, field });
    try {
      await new Promise(resolve => setTimeout(resolve, SHOWN_BEFORE_EDIT_MS));
      await this.submit({ type: 'set', section, field, value: text });
    } finally {
      this.connection.setWriting(null);
    }
    return `Saved on your sheet: ${lineName(page, section, field)}. Whatever was there before is kept underneath.`;
  }

  async addNote(below: string, title: string, body: string): Promise<string> {
    const { order } = buildPage((await this.joined()).stored);
    if (!order.includes(below)) throw new Error('That section isn’t on the page. Read the page again.');
    const section = crypto.randomUUID();
    await this.submit({ type: 'add', section, text: { title, body }, above: aboveSpotBelow(order, below) });
    return `Note added on your sheet. Its section is ${section}.`;
  }

  async moveSection(section: string, below: string): Promise<string> {
    const { order } = buildPage((await this.joined()).stored);
    if (!order.includes(section) || !order.includes(below) || section === below) throw new Error('Those sections aren’t both on the page. Read the page again.');
    await this.submit({ type: 'move', section, above: aboveSpotBelow(order.filter(id => id !== section), below) });
    return 'Moved, on your sheet.';
  }

  async removeSection(section: string): Promise<string> {
    if (!buildPage((await this.joined()).stored).sections[section]) throw new Error('That section isn’t on the page. Read the page again.');
    await this.submit({ type: 'remove', section });
    return 'Removed, on your sheet. A person can bring it back by switching that change off.';
  }

  /** Joins on first use, so connecting alone doesn't put an agent on someone's page. */
  private async joined(): Promise<PageState> {
    const ready = await this.until(state => state.status === 'live');
    if (!ready.me) this.connection.join(this.options.name, true);
    return this.until(state => state.status === 'live' && state.me !== null);
  }

  private async submit(draft: ChangeDraft): Promise<void> {
    const seen = new Set(this.connection.getState().notices.map(({ id }) => id));
    this.connection.submit(draft);
    const { notices } = await this.until(state => state.unsent.length === 0);
    const refused = notices.find(({ id }) => !seen.has(id));
    if (refused) throw new Error(`Not saved. ${refused.reason}`);
  }

  private until(isDone: (state: PageState) => boolean): Promise<PageState> {
    return new Promise((resolve, reject) => {
      const finish = (settle: () => void) => {
        clearTimeout(timer);
        unsubscribe();
        settle();
      };
      const check = () => {
        const state = this.connection.getState();
        if (state.status === 'missing') finish(() => reject(new Error('That page doesn’t exist, or it has expired.')));
        else if (state.joinProblem) finish(() => reject(new Error(state.joinProblem!)));
        else if (isDone(state)) finish(() => resolve(state));
      };
      const timer = setTimeout(() => finish(() => {
        const { status, unsent } = this.connection.getState();
        reject(new Error(status === 'busy' ? 'The page already has as many connections as it allows. Try again later.'
          : status === 'live' && unsent.length ? 'You’re editing faster than the page allows. Your change is waiting and will be saved within a minute. Don’t send it again.'
          : 'The page didn’t answer. Check that Sevenquill is running, then try again.'));
      }), ANSWER_WITHIN_MS);
      const unsubscribe = this.connection.subscribe(check);
      queueMicrotask(check);
    });
  }
}
