import { DurableObject } from 'cloudflare:workers';
import type { Author, Change, ChangeDraft } from '../shared/changes';
import { checkDraft, checkName, isId, originalKinds } from '../shared/check-change';
import { LIMITS } from '../shared/limits';
import { CLOSE_CODES, PING, PONG, type CursorSpot, type ServerMessage } from '../shared/messages';
import type { SectionKind } from '../shared/page';
import { hashToken, randomId } from './secrets';

/** Kept with each connection, so it survives the room going to sleep. */
type Connection = {
  author: string | null;
  /** True once everything stored has been sent. Sending live changes earlier would leave a gap. */
  caughtUp: boolean;
  /** Arrived when the page was full: gets the page as it is now, then is disconnected. */
  overflow: boolean;
  connectedAt: number;
};

type ChangeRow = { seq: number; ref: string; author: string; at: number; draft: string };

const RATE_WINDOW_MS = 60_000;
const CHANGES_PER_MESSAGE = 200;
// Browsers ping every 10 seconds, or about once a minute in a background tab.
const SILENT_CONNECTION_MS = 150_000;

/** One room per page. It puts changes in one order, stores them and sends them to everyone. */
export class PageRoom extends DurableObject<Env> {
  private readonly sql: SqlStorage;
  private kinds: Map<string, SectionKind> | null = null;
  private readonly cursorWindows = new WeakMap<WebSocket, { startedAt: number; count: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
  }

  /** Pages exist only after this. Opening a guessed link stores nothing. */
  create() {
    // `color` is no longer used: colors come from the joining order. It stays because older pages have it.
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS authors (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, joined_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS changes (
        seq INTEGER PRIMARY KEY, ref TEXT NOT NULL UNIQUE, author TEXT NOT NULL REFERENCES authors(id), at INTEGER NOT NULL, draft TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS changes_by_author ON changes (author, at);
      CREATE TRIGGER IF NOT EXISTS changes_never_altered BEFORE UPDATE ON changes BEGIN SELECT RAISE(ABORT, 'stored changes are never altered'); END;
      CREATE TRIGGER IF NOT EXISTS changes_never_deleted BEFORE DELETE ON changes BEGIN SELECT RAISE(ABORT, 'stored changes are never deleted'); END;
    `);
  }

  override fetch(): Response {
    const { 0: client, 1: server } = new WebSocketPair();
    // Counted before accepting, so the newcomer isn't mistaken for a connection that went silent.
    const connected = this.activeSockets().filter(socket => !connectionOf(socket).overflow).length;
    this.ctx.acceptWebSocket(server);
    saveConnection(server, { author: null, caughtUp: false, overflow: connected >= LIMITS.connectionsPerPage, connectedAt: Date.now() });
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer) {
    const message = readMessage(raw);
    if (!message) return socket.close(CLOSE_CODES.badMessage, 'That message could not be read.');

    // Answered here because a close sent before the connection finishes opening never reaches the browser.
    if (!this.exists()) return socket.close(CLOSE_CODES.pageMissing, 'This page does not exist.');
    if (message.kind === 'hello') return this.hello(socket, message);
    if (!connectionOf(socket).caughtUp) return;
    if (message.kind === 'join') return this.join(socket, message);
    if (message.kind === 'change') return this.receiveChange(socket, message);
    if (message.kind === 'cursor') return this.relayCursor(socket, message);
  }

  override webSocketClose(socket: WebSocket) {
    this.hideCursor(socket);
    socket.close();
  }

  override webSocketError(socket: WebSocket) {
    this.hideCursor(socket);
  }

  private async hello(socket: WebSocket, message: Record<string, unknown>) {
    const tokenHash = typeof message.token === 'string' ? await hashToken(message.token) : null;
    // Nothing below waits, so no other change can slip in between catching up and going live.
    const connection = connectionOf(socket);
    if (connection.caughtUp) return;
    const you = tokenHash && !connection.overflow ? this.authorByTokenHash(tokenHash) : null;
    const since = typeof message.since === 'number' && message.since > 0 ? message.since : 0;

    send(socket, { kind: 'welcome', you, authors: this.authors() });
    const missed = this.changesAfter(since);
    for (let i = 0; i < missed.length; i += CHANGES_PER_MESSAGE) {
      send(socket, { kind: 'changes', changes: missed.slice(i, i + CHANGES_PER_MESSAGE) });
    }
    if (connection.overflow) return socket.close(CLOSE_CODES.pageBusy, 'This page is full right now.');
    saveConnection(socket, { ...connection, author: you?.id ?? null, caughtUp: true });
    send(socket, { kind: 'ready' });
  }

  private async join(socket: WebSocket, message: Record<string, unknown>) {
    const name = checkName(message.name);
    if (!name.ok) return send(socket, { kind: 'join-refused', reason: name.reason });
    const token = randomId(32);
    const tokenHash = await hashToken(token);

    const connection = connectionOf(socket);
    if (connection.author) return;
    const pigment = this.authors().length;
    if (pigment >= LIMITS.authorsPerPage) {
      return send(socket, { kind: 'join-refused', reason: `This page already has ${LIMITS.authorsPerPage} authors, so you can read it but not edit it.` });
    }
    const you: Author = { id: randomId(9), name: name.value, pigment };
    this.sql.exec("INSERT INTO authors (id, name, color, token_hash, joined_at) VALUES (?, ?, '', ?, ?)", you.id, you.name, tokenHash, Date.now());
    saveConnection(socket, { ...connection, author: you.id });
    send(socket, { kind: 'joined', you, token });
    this.sendToOthers(socket, { kind: 'author', author: you });
  }

  /** Checks, stores and sends one change. Nothing here waits, so changes can't overlap. */
  private receiveChange(socket: WebSocket, message: Record<string, unknown>) {
    const { ref } = message;
    if (!isId(ref)) return socket.close(CLOSE_CODES.badMessage, 'That message could not be read.');
    const refuse = (reason: string, retryAfterMs?: number) => send(socket, { kind: 'refused', ref, reason, retryAfterMs });

    // The author comes from the connection. Nothing in the message can change it.
    const { author } = connectionOf(socket);
    if (!author) return refuse('Pick a name before editing.');

    const alreadyStored = this.changeByRef(ref);
    if (alreadyStored) return send(socket, { kind: 'changes', changes: [alreadyStored] });

    const draft = checkDraft(message.draft, this.knownKinds());
    if (!draft.ok) return refuse(draft.reason);
    const latest = this.latestSeq();
    if (latest >= LIMITS.changesPerPage) return refuse(`This page has reached its limit of ${LIMITS.changesPerPage} changes. You can still read it.`);
    const now = Date.now();
    const waitMs = this.rateLimitWait(author, now);
    if (waitMs > 0) return refuse('You are editing very quickly. Your change will be sent shortly.', waitMs);

    const change = this.store(draft.value, { seq: latest + 1, ref, author, at: now });
    send(socket, { kind: 'changes', changes: [change] });
    this.sendToOthers(socket, { kind: 'changes', changes: [change] });
  }

  private store(draft: ChangeDraft, stamp: { seq: number; ref: string; author: string; at: number }): Change {
    this.sql.exec('INSERT INTO changes (seq, ref, author, at, draft) VALUES (?, ?, ?, ?, ?)', stamp.seq, stamp.ref, stamp.author, stamp.at, JSON.stringify(draft));
    if (draft.type === 'add') this.knownKinds().set(draft.section, 'note');
    return { ...draft, ...stamp };
  }

  /** Passed on and forgotten. Cursors are never stored. */
  private relayCursor(socket: WebSocket, message: Record<string, unknown>) {
    const { author } = connectionOf(socket);
    if (!author) return;
    const spot = message.spot === null ? null : readSpot(message.spot);
    if (spot === undefined || (spot && !this.cursorAllowed(socket))) return;
    this.sendToOthers(socket, { kind: 'cursor', author, spot });
  }

  private hideCursor(socket: WebSocket) {
    const { author } = connectionOf(socket);
    if (author) this.sendToOthers(socket, { kind: 'cursor', author, spot: null });
  }

  private cursorAllowed(socket: WebSocket): boolean {
    const now = Date.now();
    const current = this.cursorWindows.get(socket);
    if (!current || now - current.startedAt >= 1000) {
      this.cursorWindows.set(socket, { startedAt: now, count: 1 });
      return true;
    }
    current.count += 1;
    return current.count <= LIMITS.cursorsPerSecondAccepted;
  }

  /** Connections still in use. Ones that went silent without closing are dropped, so they don't hold a place. */
  private activeSockets(): WebSocket[] {
    const now = Date.now();
    return this.ctx.getWebSockets().filter(socket => {
      if (socket.readyState !== WebSocket.OPEN) return false;
      const lastHeard = this.ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? connectionOf(socket).connectedAt;
      if (now - lastHeard < SILENT_CONNECTION_MS) return true;
      socket.close(1001, 'No longer responding.');
      return false;
    });
  }

  private sendToOthers(sender: WebSocket, message: ServerMessage) {
    for (const socket of this.ctx.getWebSockets()) {
      if (socket !== sender && connectionOf(socket).caughtUp) send(socket, message);
    }
  }

  private exists(): boolean {
    return this.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'changes'").toArray().length > 0;
  }

  private authors(): Author[] {
    const joined = this.sql.exec<{ id: string; name: string }>('SELECT id, name FROM authors ORDER BY rowid').toArray();
    return joined.map((author, pigment) => ({ ...author, pigment }));
  }

  private authorByTokenHash(tokenHash: string): Author | null {
    const found = this.sql.exec<{ id: string }>('SELECT id FROM authors WHERE token_hash = ?', tokenHash).toArray()[0];
    return this.authors().find(author => author.id === found?.id) ?? null;
  }

  private latestSeq(): number {
    return this.sql.exec<{ seq: number | null }>('SELECT MAX(seq) AS seq FROM changes').one().seq ?? 0;
  }

  private changesAfter(seq: number): Change[] {
    return this.sql.exec<ChangeRow>('SELECT seq, ref, author, at, draft FROM changes WHERE seq > ? ORDER BY seq', seq).toArray().map(toChange);
  }

  private changeByRef(ref: string): Change | null {
    const row = this.sql.exec<ChangeRow>('SELECT seq, ref, author, at, draft FROM changes WHERE ref = ?', ref).toArray()[0];
    return row ? toChange(row) : null;
  }

  /** How long this author has to wait, or 0. Counted from stored changes, so sleeping or restarting doesn't reset it. */
  private rateLimitWait(author: string, now: number): number {
    const limit = Number(this.env.CHANGES_PER_MINUTE ?? LIMITS.changesPerMinute);
    const row = this.sql
      .exec<{ at: number }>('SELECT at FROM changes WHERE author = ? AND at > ? ORDER BY at DESC LIMIT 1 OFFSET ?', author, now - RATE_WINDOW_MS, limit - 1)
      .toArray()[0];
    return row ? row.at + RATE_WINDOW_MS - now : 0;
  }

  private knownKinds(): Map<string, SectionKind> {
    if (!this.kinds) {
      this.kinds = originalKinds();
      for (const change of this.changesAfter(0)) if (change.type === 'add') this.kinds.set(change.section, 'note');
    }
    return this.kinds;
  }
}

function connectionOf(socket: WebSocket): Connection {
  return (socket.deserializeAttachment() as Connection | null) ?? { author: null, caughtUp: false, overflow: false, connectedAt: 0 };
}

function saveConnection(socket: WebSocket, connection: Connection) {
  socket.serializeAttachment(connection);
}

function send(socket: WebSocket, message: ServerMessage) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

// The stamp goes last, so nothing inside a stored draft can replace what the server decided.
function toChange({ draft, ...stamp }: ChangeRow): Change {
  return { ...(JSON.parse(draft) as ChangeDraft), ...stamp };
}

function readMessage(raw: string | ArrayBuffer): Record<string, unknown> | null {
  if (typeof raw !== 'string' || raw.length > LIMITS.messageLength) return null;
  try {
    const message: unknown = JSON.parse(raw);
    return typeof message === 'object' && message !== null ? (message as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function readSpot(raw: unknown): CursorSpot | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const { section, field, x, y } = raw as Record<string, unknown>;
  const isShortText = (value: unknown): value is string => typeof value === 'string' && value.length <= 64;
  const isFraction = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1;
  if (!isShortText(section) || !(field === null || isShortText(field)) || !isFraction(x) || !isFraction(y)) return undefined;
  return { section, field, x, y };
}
