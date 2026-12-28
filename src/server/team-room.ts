import { DurableObject } from 'cloudflare:workers';
import { isId } from '../shared/check-change';
import { LIMITS } from '../shared/limits';
import { CLOSE_CODES, PING, PONG } from '../shared/messages';
import type { Checked } from '../shared/blueprint/blueprint';
import type { AppPlan } from '../shared/blueprint/changes';
import type { Made } from '../shared/blueprint/made-app';
import { checkProfile, isProgress, isUnfinished, type Progress, REQUEST_LENGTH, tidy } from '../shared/mix/designers';
import { type Stored, type Team, type TeamAnswer, WRONG_KEY } from '../shared/team-messages';
import { readMessage } from './read-message';
import { hashToken, randomId } from './secrets';

/** Kept with each connection, so it survives the room going to sleep. */
type Connection = {
  /** Proved it has the team key. It speaks for this page's designers and nobody else. */
  isTeam: boolean;
  /** Set once someone has joined. Their changes are theirs because of this, not because of anything they send. */
  person: string | null;
  caughtUp: boolean;
  overflow: boolean;
  connectedAt: number;
};
type ChangeRow = { seq: number; ref: string; author: string; at: number; draft: string };

const RATE_WINDOW_MS = 60_000;
const CHANGES_PER_MESSAGE = 100;
const LONGEST_MESSAGE = 300_000;
const SILENT_VIEWER_MS = 150_000;
/** The helper pings every 10 seconds and never runs in a background tab. */
const SILENT_TEAM_MS = 45_000;
const TEAM_CHECK_MS = 30_000;

/** What every page made by a team shares: one team with a key, people who watch or pick, and one stored order of changes. Each kind of page decides what may be stored. */
export abstract class TeamRoom<Draft extends object> extends DurableObject<Env> {
  protected readonly sql: SqlStorage;
  /** What someone is told when they can't take part. */
  protected readonly cannotJoin: string = 'Nobody can pick on this page.';
  protected abstract checkTeamDraft(raw: unknown): Checked<Draft>;
  protected abstract checkPersonDraft(raw: unknown): Checked<Draft>;
  /** Makes any tables only this kind of page has. */
  protected setUp(): void {}
  protected plan(): AppPlan | null { return null; }
  protected takesPicks(): boolean { return true; }
  /** Anything else the team may send. Only a connection with the team key gets this far. */
  protected receiveFromTeam(_socket: WebSocket, _message: Record<string, unknown>): void {}

  /** Where this page's finished app is. Only app pages have one. */
  protected made(): Made | null { return null; }
  protected finish(socket: WebSocket, _person: string, _message: Record<string, unknown>): void | Promise<void> { send(socket, { kind: 'finish-refused', reason: 'There’s nothing to finish on this page.' }); }
  /** Anything kept elsewhere for this page goes first. */
  protected async tidyUp(): Promise<void> {}

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
  }

  /** Makes the page and returns its team key. Only the hash is kept, so the key can't be read back. */
  async create(): Promise<string> {
    const key = randomId(32);
    const keyHash = await hashToken(key);
    this.sql.exec(`
      CREATE TABLE page (key_hash TEXT NOT NULL, request TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
      CREATE TABLE designers (id TEXT PRIMARY KEY, name TEXT NOT NULL, style TEXT NOT NULL, view TEXT NOT NULL, progress TEXT NOT NULL DEFAULT 'waiting');
      CREATE TABLE people (id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, joined_at INTEGER NOT NULL);
      CREATE TABLE changes (
        seq INTEGER PRIMARY KEY, ref TEXT NOT NULL UNIQUE, author TEXT NOT NULL, at INTEGER NOT NULL, draft TEXT NOT NULL
      );
      CREATE INDEX changes_by_author ON changes (author, at);
      CREATE TRIGGER changes_never_altered BEFORE UPDATE ON changes BEGIN SELECT RAISE(ABORT, 'stored changes are never altered'); END;
      CREATE TRIGGER changes_never_deleted BEFORE DELETE ON changes BEGIN SELECT RAISE(ABORT, 'stored changes are never deleted'); END;
    `);
    this.setUp();
    this.sql.exec('INSERT INTO page (key_hash, created_at) VALUES (?, ?)', keyHash, Date.now());
    await this.ctx.storage.setAlarm(this.expiresAt());
    return key;
  }

  /** Notices a helper that vanished without closing, and deletes a page nobody has changed for a long time. */
  override async alarm() {
    if (!this.exists()) return;
    if (this.expiresAt() <= Date.now()) {
      for (const socket of this.ctx.getWebSockets()) socket.close(CLOSE_CODES.pageMissing, 'This page has expired.');
      await this.tidyUp();
      return this.ctx.storage.deleteAll();
    }
    const isTeamHere = this.ctx.getWebSockets().some(socket => connectionOf(socket).isTeam && this.isHeard(socket, SILENT_TEAM_MS));
    if (!isTeamHere) this.stopUnfinished();
    await this.ctx.storage.setAlarm(this.hasUnfinished() ? Date.now() + TEAM_CHECK_MS : this.expiresAt());
  }

  private expiresAt(): number {
    const { at } = this.sql.exec<{ at: number }>('SELECT MAX(created_at, COALESCE((SELECT MAX(at) FROM changes), 0)) AS at FROM page').one();
    return Math.max(at, this.made()?.at ?? 0) + Number(this.env.PAGE_LIFETIME_MS ?? LIMITS.pageLifetimeMs);
  }

  override fetch(): Response {
    const { 0: client, 1: server } = new WebSocketPair();
    const viewers = this.ctx.getWebSockets().filter(socket => {
      const { isTeam, overflow } = connectionOf(socket);
      return !isTeam && !overflow && this.isHeard(socket, SILENT_VIEWER_MS);
    });
    this.ctx.acceptWebSocket(server);
    saveConnection(server, { isTeam: false, person: null, caughtUp: false, overflow: viewers.length >= LIMITS.connectionsPerPage, connectedAt: Date.now() });
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer) {
    const message = readMessage(raw);
    if (!message) return socket.close(CLOSE_CODES.badMessage, 'That message could not be read.');
    if (!this.exists()) return socket.close(CLOSE_CODES.pageMissing, 'This page does not exist.');
    if (message.kind === 'hello') return this.hello(socket, message);
    if (!connectionOf(socket).caughtUp) return;
    if (message.kind === 'join') return this.join(socket);
    if (message.kind === 'change') return this.receiveChange(socket, message);
    if (message.kind === 'finish') {
      const { person } = connectionOf(socket);
      return person ? this.finish(socket, person, message) : send(socket, { kind: 'finish-refused', reason: 'Join the page before finishing the app.' });
    }
    if (!connectionOf(socket).isTeam) return send(socket, { kind: 'refused', ref: null, reason: 'Only this page’s own designers can do that.' });
    if (message.kind === 'team') return this.receiveTeam(socket, message);
    if (message.kind === 'progress') return this.receiveProgress(message);
    return this.receiveFromTeam(socket, message);
  }

  override webSocketClose(socket: WebSocket) {
    if (connectionOf(socket).isTeam) this.stopUnfinished();
    socket.close();
  }

  override webSocketError(socket: WebSocket) {
    if (connectionOf(socket).isTeam) this.stopUnfinished();
  }

  private async hello(socket: WebSocket, message: Record<string, unknown>) {
    const keyHash = typeof message.key === 'string' ? await hashToken(message.key) : null;
    const tokenHash = typeof message.token === 'string' ? await hashToken(message.token) : null;
    // Nothing below waits, so no other change can slip in between catching up and going live.
    const connection = connectionOf(socket);
    if (connection.caughtUp) return;
    const isTeam = keyHash !== null && keyHash === this.sql.exec<{ key_hash: string }>('SELECT key_hash FROM page').one().key_hash;
    if (keyHash && !isTeam) return socket.close(WRONG_KEY, 'That team key is not for this page.');
    if (isTeam) this.replaceTeam(socket);

    const since = typeof message.since === 'number' && message.since > 0 ? message.since : 0;
    const you = tokenHash && !isTeam && !connection.overflow && this.takesPicks() ? this.personByTokenHash(tokenHash) : null;
    send(socket, { kind: 'welcome', team: this.team(), you, plan: this.plan(), made: this.made() });
    for (const changes of inBatches(this.changesAfter(since))) send(socket, { kind: 'changes', changes });
    // The team has its own place, so a page full of viewers can't lock it out.
    if (connection.overflow && !isTeam) return socket.close(CLOSE_CODES.pageBusy, 'This page is full right now.');
    saveConnection(socket, { ...connection, isTeam, person: you, overflow: false, caughtUp: true });
    send(socket, { kind: 'ready' });
  }

  private async join(socket: WebSocket) {
    const token = randomId(32);
    const tokenHash = await hashToken(token);
    // Nothing below waits, so asking twice can't make one connection two people.
    const connection = connectionOf(socket);
    if (connection.isTeam || connection.person) return;
    const refuse = (reason: string) => send(socket, { kind: 'join-refused', reason });
    if (!this.takesPicks()) return refuse(this.cannotJoin);
    const { joined } = this.sql.exec<{ joined: number }>('SELECT COUNT(*) AS joined FROM people').one();
    if (joined >= LIMITS.authorsPerPage) return refuse(`${LIMITS.authorsPerPage} people are already mixing this page, so you can look but not pick.`);
    const you = randomId(9);
    this.sql.exec('INSERT INTO people (id, token_hash, joined_at) VALUES (?, ?, ?)', you, tokenHash, Date.now());
    saveConnection(socket, { ...connection, person: you });
    send(socket, { kind: 'joined', you, token });
  }

  /** One team connection at a time. The old one is usually a dropped connection that hasn't been noticed yet. */
  private replaceTeam(newcomer: WebSocket) {
    for (const socket of this.ctx.getWebSockets()) {
      const connection = connectionOf(socket);
      if (socket === newcomer || !connection.isTeam) continue;
      saveConnection(socket, { ...connection, isTeam: false });
      socket.close(1000, 'The team connected again.');
    }
  }

  private receiveTeam(socket: WebSocket, message: Record<string, unknown>) {
    const refuse = (reason: string) => send(socket, { kind: 'refused', ref: null, reason });
    if (this.team()) return refuse('This page already has its team.');
    const request = tidy(message.request, REQUEST_LENGTH);
    const listed = Array.isArray(message.designers) ? message.designers : [];
    if (!request || !listed.length || listed.length > LIMITS.designersPerPage) return refuse(`A team needs a request and 1 to ${LIMITS.designersPerPage} designers.`);
    const profiles = listed.map(checkProfile).filter(profile => profile !== null);
    const names = new Set(profiles.map(({ name }) => name.toLowerCase()));
    if (profiles.length !== listed.length || names.size !== listed.length) return refuse('Every designer needs their own name, a style and a view.');

    this.sql.exec('UPDATE page SET request = ?', request);
    for (const { name, style, view } of profiles) this.sql.exec('INSERT INTO designers (id, name, style, view) VALUES (?, ?, ?, ?)', randomId(9), name, style, view);
    this.sendToAll({ kind: 'team', team: this.team()! });
    void this.ctx.storage.setAlarm(Date.now() + TEAM_CHECK_MS);
  }

  /** Checks, stores and sends one change. Nothing here waits, so changes can't overlap. */
  private receiveChange(socket: WebSocket, message: Record<string, unknown>) {
    const { ref } = message;
    if (!isId(ref)) return socket.close(CLOSE_CODES.badMessage, 'That message could not be read.');
    const refuse = (reason: string, retryAfterMs?: number) => send(socket, { kind: 'refused', ref, reason, retryAfterMs });

    const { isTeam, person } = connectionOf(socket);
    const author = isTeam ? this.ownDesigner(message.designer) : person;
    if (!author) return refuse(isTeam ? 'That designer isn’t on this page’s team.' : 'Join the page before picking anything.');

    const alreadyStored = this.changeByRef(ref);
    if (alreadyStored) return send(socket, { kind: 'changes', changes: [alreadyStored] });

    const checked = isTeam ? this.checkTeamDraft(message.draft) : this.checkPersonDraft(message.draft);
    if (!checked.ok) return refuse(checked.reasons.join('. ').slice(0, 1000));
    const draft = checked.value;
    if (!isTeam && this.picks() >= LIMITS.picksPerPage) return refuse('This page has taken as many picks as it can hold.');
    const latest = this.sql.exec<{ seq: number | null }>('SELECT MAX(seq) AS seq FROM changes').one().seq ?? 0;
    if (latest >= LIMITS.changesPerPage) return refuse(`This page has reached its limit of ${LIMITS.changesPerPage} changes.`);
    const now = Date.now();
    const waitMs = this.rateLimitWait(author, now);
    if (waitMs > 0) return refuse('That’s a lot of changes at once. This one will be sent shortly.', waitMs);

    this.sql.exec('INSERT INTO changes (seq, ref, author, at, draft) VALUES (?, ?, ?, ?, ?)', latest + 1, ref, author, now, JSON.stringify(draft));
    this.sendToAll({ kind: 'changes', changes: [{ ...draft, seq: latest + 1, ref, author, at: now }] });
  }

  /** The connection proved which team it is. The name in the message only chooses among that team's own designers. */
  private ownDesigner = (named: unknown): string | null => this.team()?.designers.find(({ id }) => id === named)?.id ?? null;

  private personByTokenHash = (tokenHash: string): string | null => this.sql.exec<{ id: string }>('SELECT id FROM people WHERE token_hash = ?', tokenHash).toArray()[0]?.id ?? null;

  private readonly picks = (): number => this.sql.exec<{ picks: number }>('SELECT COUNT(*) AS picks FROM changes WHERE author IN (SELECT id FROM people)').one().picks;

  protected changeByRef(ref: string): Stored<Draft> | null {
    const row = this.sql.exec<ChangeRow>('SELECT seq, ref, author, at, draft FROM changes WHERE ref = ?', ref).toArray()[0];
    return row ? toChange<Draft>(row) : null;
  }

  private receiveProgress(message: Record<string, unknown>) {
    const { designer, progress } = message;
    if (!isProgress(progress) || progress === 'waiting') return;
    if (typeof designer !== 'string' || !this.team()?.designers.some(({ id }) => id === designer)) return;
    this.setProgress(designer, progress);
    if (isUnfinished(progress)) void this.ctx.storage.setAlarm(Date.now() + TEAM_CHECK_MS);
  }

  private setProgress(designer: string, progress: Progress) {
    this.sql.exec('UPDATE designers SET progress = ? WHERE id = ?', progress, designer);
    this.sendToAll({ kind: 'progress', designer, progress });
  }

  private unfinished = () => Object.entries(this.team()?.progress ?? {}).filter(([, progress]) => isUnfinished(progress));
  private hasUnfinished = () => this.unfinished().length > 0;

  /** Without the helper nobody is working, so nobody should look as if they are. If it comes back, it says who still is. */
  private stopUnfinished() {
    if (!this.exists()) return;
    // Someone being checked had already made everything, so it's only the check that never happened.
    for (const [designer, progress] of this.unfinished()) this.setProgress(designer, progress === 'checking' ? 'unchecked' : 'stopped');
  }

  private exists(): boolean {
    return this.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'page'").toArray().length > 0;
  }

  protected team(): Team | null {
    const rows = this.sql.exec<{ id: string; name: string; style: string; view: string; progress: Progress }>('SELECT id, name, style, view, progress FROM designers ORDER BY rowid').toArray();
    if (!rows.length) return null;
    return {
      request: this.sql.exec<{ request: string }>('SELECT request FROM page').one().request,
      designers: rows.map(({ progress: _progress, ...designer }) => designer),
      progress: Object.fromEntries(rows.map(({ id, progress }) => [id, progress])),
    };
  }

  private changesAfter(seq: number): Stored<Draft>[] {
    return this.sql.exec<ChangeRow>('SELECT seq, ref, author, at, draft FROM changes WHERE seq > ? ORDER BY seq', seq).toArray().map(row => toChange<Draft>(row));
  }

  /** How long this author has to wait, or 0. Counted from stored changes, so a restart doesn't reset it. */
  private rateLimitWait(author: string, now: number): number {
    const limit = Number(this.env.CHANGES_PER_MINUTE ?? LIMITS.changesPerMinute);
    const row = this.sql
      .exec<{ at: number }>('SELECT at FROM changes WHERE author = ? AND at > ? ORDER BY at DESC LIMIT 1 OFFSET ?', author, now - RATE_WINDOW_MS, limit - 1)
      .toArray()[0];
    return row ? row.at + RATE_WINDOW_MS - now : 0;
  }

  private isHeard(socket: WebSocket, silentMs: number): boolean {
    if (socket.readyState !== WebSocket.OPEN) return false;
    const lastHeard = this.ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? connectionOf(socket).connectedAt;
    return Date.now() - lastHeard < silentMs;
  }

  protected sendToOthers(sender: WebSocket, answer: TeamAnswer<Draft>) {
    for (const socket of this.ctx.getWebSockets()) if (socket !== sender && connectionOf(socket).caughtUp) send(socket, answer);
  }
  protected sendToAll(answer: TeamAnswer<Draft>) {
    for (const socket of this.ctx.getWebSockets()) if (connectionOf(socket).caughtUp) send(socket, answer);
  }
}

function connectionOf(socket: WebSocket): Connection {
  return (socket.deserializeAttachment() as Connection | null) ?? { isTeam: false, person: null, caughtUp: false, overflow: false, connectedAt: 0 };
}

function saveConnection(socket: WebSocket, connection: Connection) {
  socket.serializeAttachment(connection);
}

export function send<Draft>(socket: WebSocket, answer: TeamAnswer<Draft>) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(answer));
}

// The stamp goes last, so nothing inside a stored draft can replace what the server decided.
function toChange<Draft>({ draft, ...stamp }: ChangeRow): Stored<Draft> {
  return { ...(JSON.parse(draft) as Draft), ...stamp };
}

/** A designed part can be long, so a message is limited by size as well as by count. */
function* inBatches<Change>(changes: Change[]): Generator<Change[]> {
  let batch: Change[] = [], length = 0;
  for (const change of changes) {
    const size = JSON.stringify(change).length;
    if (batch.length && (batch.length >= CHANGES_PER_MESSAGE || length + size > LONGEST_MESSAGE)) { yield batch; batch = []; length = 0; }
    batch.push(change);
    length += size;
  }
  if (batch.length) yield batch;
}
