import type { Author, Change, ChangeDraft, UnsentChange } from '../shared/changes';
import { checkDraft, originalKinds } from '../shared/check-change';
import { LIMITS } from '../shared/limits';
import { CLOSE_CODES, PING, PONG, type ClientMessage, type CursorSpot, type ServerMessage } from '../shared/messages';
import { loadToken, loadUnsent, removeUnsent, saveToken, saveUnsent, type BrowserStorage, type SavedChange } from './saved-work';

export type Status = 'connecting' | 'live' | 'offline' | 'busy' | 'missing';
export type Notice = { id: string; reason: string; text: string | null };

export type PageState = {
  status: Status;
  /** False until the stored changes have arrived once. */
  loaded: boolean;
  me: Author | null;
  authors: Author[];
  /** Stored changes, in the server's order. */
  stored: Change[];
  /** My own changes that aren't confirmed yet, oldest first. */
  unsent: UnsentChange[];
  cursors: Record<string, CursorSpot>;
  joinProblem: string | null;
  notices: Notice[];
};

type Options = { pageId: string; socketAddress: string; storage: BrowserStorage };

const PING_EVERY_MS = 10_000;
const SILENCE_LIMIT_MS = 25_000;
const FIRST_RETRY_MS = 400;
const LONGEST_RETRY_MS = 8_000;
const BUSY_RETRY_MS = 15_000;
const CURSOR_GAP_MS = 1000 / LIMITS.cursorsPerSecond;

/**
 * Keeps one browser in step with a page's room. It knows nothing about React.
 *
 * Unsent changes go one at a time, each waiting for its answer. That keeps my own changes in the order
 * I made them, even when the rate limit asks one of them to wait.
 */
export class PageConnection {
  private state: PageState = { status: 'connecting', loaded: false, me: null, authors: [], stored: [], unsent: [], cursors: {}, joinProblem: null, notices: [] };
  private readonly listeners = new Set<() => void>();
  private readonly storedBySeq = new Map<number, Change>();
  private saved: SavedChange[];
  private socket: WebSocket | null = null;
  private running = false;
  private ready = false;
  private awaiting: string | null = null;
  private wantedName: string | null = null;
  private failures = 0;
  private lastHeard = 0;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private resendTimer?: ReturnType<typeof setTimeout>;
  private pingTimer?: ReturnType<typeof setInterval>;
  private cursorTimer?: ReturnType<typeof setTimeout>;
  private nextSpot: CursorSpot | null = null;
  private lastCursorAt = 0;

  constructor(private readonly options: Options) {
    this.saved = loadUnsent(options.storage, options.pageId);
  }

  getState = (): PageState => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  start() {
    if (this.running) return;
    this.running = true;
    this.connect();
  }

  stop() {
    this.running = false;
    clearTimeout(this.retryTimer);
    this.dropSocket();
    if (this.state.status !== 'missing') this.update({ status: 'offline', cursors: {} });
  }

  /** Skips the wait before the next try, for when the network comes back. */
  retryNow() {
    if (this.running && !this.socket && this.state.status !== 'missing') this.connect();
  }

  join(name: string) {
    this.wantedName = name;
    this.update({ joinProblem: null });
    if (this.ready) this.send({ kind: 'join', name });
  }

  /** Shows a finished change at once, saves it in this browser and sends it when possible. */
  submit(draft: ChangeDraft) {
    const checked = checkDraft(draft, this.knownKinds());
    if (!checked.ok) return this.notify(checked.reason, draft);
    const change = saveUnsent(this.options.storage, this.options.pageId, checked.value);
    this.saved = [...this.saved, change];
    this.update({});
    this.sendNext();
  }

  /** Sends at most ten positions a second, always ending with the latest. */
  moveCursor(spot: CursorSpot | null) {
    this.nextSpot = spot;
    if (this.cursorTimer !== undefined) return;
    const wait = Math.max(0, this.lastCursorAt + CURSOR_GAP_MS - Date.now());
    this.cursorTimer = setTimeout(() => {
      this.cursorTimer = undefined;
      this.lastCursorAt = Date.now();
      if (this.ready && this.state.me) this.send({ kind: 'cursor', spot: this.nextSpot });
    }, wait);
  }

  dismissNotice(id: string) {
    this.update({ notices: this.state.notices.filter(notice => notice.id !== id) });
  }

  private connect() {
    clearTimeout(this.retryTimer);
    const socket = new WebSocket(this.options.socketAddress);
    this.socket = socket;
    this.lastHeard = Date.now();
    socket.onopen = () => {
      const since = this.state.stored.at(-1)?.seq ?? 0;
      this.send({ kind: 'hello', since, token: loadToken(this.options.storage, this.options.pageId) });
    };
    socket.onmessage = event => {
      if (socket !== this.socket) return;
      this.lastHeard = Date.now();
      if (event.data !== PONG) this.receive(JSON.parse(event.data as string) as ServerMessage);
    };
    socket.onclose = event => {
      if (socket === this.socket) this.connectionLost(event.code);
    };
    this.pingTimer = setInterval(() => this.checkAlive(), PING_EVERY_MS);
  }

  /** A phone that loses its signal may never be told, so silence counts as a lost connection. */
  private checkAlive() {
    if (Date.now() - this.lastHeard > SILENCE_LIMIT_MS) return this.connectionLost();
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(PING);
  }

  private connectionLost(code?: number) {
    this.dropSocket();
    if (code === CLOSE_CODES.pageMissing) return this.update({ status: 'missing' });
    const busy = code === CLOSE_CODES.pageBusy;
    this.update({ status: busy ? 'busy' : 'offline', cursors: {}, loaded: this.state.loaded || busy });
    if (!this.running) return;
    const backoff = Math.min(FIRST_RETRY_MS * 2 ** this.failures++, LONGEST_RETRY_MS);
    const wait = busy ? BUSY_RETRY_MS : backoff * (0.75 + Math.random() / 2);
    this.retryTimer = setTimeout(() => this.connect(), wait);
  }

  private dropSocket() {
    const { socket } = this;
    this.socket = null;
    this.ready = false;
    this.awaiting = null;
    clearInterval(this.pingTimer);
    clearTimeout(this.resendTimer);
    clearTimeout(this.cursorTimer);
    this.cursorTimer = undefined;
    socket?.close();
  }

  private receive(message: ServerMessage) {
    switch (message.kind) {
      case 'welcome':
        return this.update({ me: message.you, authors: message.authors });
      case 'changes':
        return this.receiveChanges(message.changes);
      case 'ready':
        this.ready = true;
        this.failures = 0;
        this.update({ status: 'live', loaded: true });
        if (!this.state.me && this.wantedName) this.send({ kind: 'join', name: this.wantedName });
        return this.sendNext();
      case 'joined':
        saveToken(this.options.storage, this.options.pageId, message.token);
        this.wantedName = null;
        this.update({ me: message.you, authors: [...this.state.authors, message.you] });
        return this.sendNext();
      case 'join-refused':
        this.wantedName = null;
        return this.update({ joinProblem: message.reason });
      case 'author':
        return this.update({ authors: [...this.state.authors, message.author] });
      case 'refused':
        return this.receiveRefusal(message.ref, message.reason, message.retryAfterMs);
      case 'cursor': {
        const { [message.author]: _old, ...others } = this.state.cursors;
        return this.update({ cursors: message.spot ? { ...others, [message.author]: message.spot } : others });
      }
    }
  }

  private receiveChanges(changes: Change[]) {
    for (const change of changes) {
      this.storedBySeq.set(change.seq, change);
      this.forgetUnsent(change.ref);
    }
    this.update({ stored: [...this.storedBySeq.values()].sort((a, b) => a.seq - b.seq) });
    this.sendNext();
  }

  private receiveRefusal(ref: string, reason: string, retryAfterMs?: number) {
    if (retryAfterMs !== undefined) {
      this.resendTimer = setTimeout(() => {
        this.awaiting = null;
        this.sendNext();
      }, retryAfterMs);
      return;
    }
    const refused = this.saved.find(change => change.ref === ref);
    this.forgetUnsent(ref);
    if (refused) this.notify(reason, refused.draft);
    this.sendNext();
  }

  private sendNext() {
    const next = this.saved[0];
    if (!next || !this.ready || !this.state.me || this.awaiting) return;
    this.awaiting = next.ref;
    this.send({ kind: 'change', ref: next.ref, draft: next.draft });
  }

  private forgetUnsent(ref: string) {
    if (this.awaiting === ref) this.awaiting = null;
    if (!this.saved.some(change => change.ref === ref)) return;
    this.saved = this.saved.filter(change => change.ref !== ref);
    removeUnsent(this.options.storage, this.options.pageId, ref);
  }

  private knownKinds() {
    const kinds = originalKinds();
    for (const change of this.state.stored) if (change.type === 'add') kinds.set(change.section, 'note');
    for (const { draft } of this.saved) if (draft.type === 'add') kinds.set(draft.section, 'note');
    return kinds;
  }

  /** Keeps the person's text on screen when a change can't be saved. */
  private notify(reason: string, draft: ChangeDraft) {
    const text = draft.type === 'set' ? draft.value : draft.type === 'add' ? `${draft.text.title} ${draft.text.body}` : null;
    this.update({ notices: [...this.state.notices, { id: crypto.randomUUID(), reason, text }] });
  }

  private send(message: ClientMessage) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private update(part: Partial<PageState>) {
    const me = part.me !== undefined ? part.me : this.state.me;
    const unsent = this.saved.map(({ ref, draft }) => ({ ...draft, ref, author: me?.id ?? '' }));
    this.state = { ...this.state, ...part, unsent };
    for (const listener of this.listeners) listener();
  }
}
