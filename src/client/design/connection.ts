import { CLOSE_CODES, PING, PONG } from '../../shared/messages';
import type { AgentDraft, PersonDraft, UnsentMixChange } from '../../shared/mix/changes';
import type { Profile, Progress } from '../../shared/mix/designers';
import { type DesignAnswer, type DesignMessage, type MixChange, type Team, WRONG_KEY } from '../../shared/mix/messages';

export type DesignState = {
  status: 'connecting' | 'live' | 'offline' | 'busy' | 'missing';
  /** False until everything stored has arrived once. */
  loaded: boolean;
  team: Team | null;
  /** Stored changes, in the server's order. */
  changes: MixChange[];
  /** What this person did that the server hasn't confirmed. Shown at once, after everything stored. */
  pending: UnsentMixChange[];
  /** The last thing the server turned down, in its words. */
  problem: string | null;
};

type Options = {
  socketAddress: string;
  /** Only the helper that made the page has one. */
  teamKey?: string;
  onRefused?: (reason: string) => void;
  /** Where this browser keeps the token that proves who it is on this page. */
  token?: { load: () => string | null; save: (token: string) => void };
};
type Unconfirmed = { ref: string; designer: string; draft: AgentDraft } | { ref: string; draft: PersonDraft };

const PING_EVERY_MS = 10_000;
const SILENCE_LIMIT_MS = 25_000;
const FIRST_RETRY_MS = 400;
const LONGEST_RETRY_MS = 8_000;
const BUSY_RETRY_MS = 15_000;

/** Keeps one designer page in step with its room, for a browser mixing it or for the helper filling it. It knows nothing about React. */
export class DesignConnection {
  private state: DesignState = { status: 'connecting', loaded: false, team: null, changes: [], pending: [], problem: null };
  private readonly listeners = new Set<() => void>();
  private readonly bySeq = new Map<number, MixChange>();
  /** Sent again after every reconnection. The `ref` makes that harmless. */
  private readonly unconfirmed = new Map<string, Unconfirmed>();
  private readonly latestProgress = new Map<string, Progress>();
  private socket: WebSocket | null = null;
  private isRunning = false;
  private isReady = false;
  private hasJoined = false;
  private isJoining = false;
  private failures = 0;
  private lastHeard = 0;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private pingTimer?: ReturnType<typeof setInterval>;

  constructor(private readonly options: Options) {}

  getState = (): DesignState => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.connect();
  }

  stop() {
    this.isRunning = false;
    clearTimeout(this.retryTimer);
    this.dropSocket();
    if (this.state.status !== 'missing') this.update({ status: 'offline' });
  }

  /** Skips the wait before the next try, for when the network comes back. */
  retryNow() {
    if (this.isRunning && !this.socket && this.state.status !== 'missing') this.connect();
  }

  /** Resolves once this is true, or fails after `timeoutMs`. */
  async until(isTrue: (state: DesignState) => boolean, timeoutMs = 10_000): Promise<DesignState> {
    if (isTrue(this.state)) return this.state;
    return new Promise((resolve, reject) => {
      const finish = (settle: () => void) => { clearTimeout(timer); unsubscribe(); settle(); };
      const unsubscribe = this.subscribe(() => { if (isTrue(this.state)) finish(() => resolve(this.state)); });
      const timer = setTimeout(() => finish(() => reject(new Error('The page didn’t answer in time.'))), timeoutMs);
    });
  }

  async register(request: string, designers: Profile[]): Promise<Team> {
    await this.until(({ status }) => status === 'live');
    this.send({ kind: 'team', request, designers });
    return (await this.until(({ team }) => team !== null)).team!;
  }

  /** Adds to one designer's sheet. */
  submit(designer: string, draft: AgentDraft) {
    const change = { ref: crypto.randomUUID(), designer, draft };
    this.unconfirmed.set(change.ref, change);
    if (this.isReady) this.send({ kind: 'change', ...change });
  }

  /** Changes the shared page. The first one asks for a place on it. */
  mix(draft: PersonDraft) {
    const change = { ref: crypto.randomUUID(), draft };
    this.unconfirmed.set(change.ref, change);
    this.update({ pending: [...this.state.pending, { ...draft, ref: change.ref, author: '' }], problem: null });
    if (this.hasJoined && this.isReady) this.send({ kind: 'change', ...change });
    else this.join();
  }

  private join() {
    if (!this.isReady || this.isJoining || this.hasJoined) return;
    this.isJoining = true;
    this.send({ kind: 'join' });
  }

  private sendUnconfirmed() {
    for (const change of this.unconfirmed.values()) if ('designer' in change || this.hasJoined) this.send({ kind: 'change', ...change });
  }

  private forget(ref: string) {
    this.unconfirmed.delete(ref);
    return this.state.pending.filter(change => change.ref !== ref);
  }

  setProgress(designer: string, progress: Progress) {
    this.latestProgress.set(designer, progress);
    if (this.isReady) this.send({ kind: 'progress', designer, progress });
  }

  private connect() {
    clearTimeout(this.retryTimer);
    const socket = new WebSocket(this.options.socketAddress);
    this.socket = socket;
    this.lastHeard = Date.now();
    socket.onopen = () => this.send({ kind: 'hello', since: this.state.changes.at(-1)?.seq ?? 0, key: this.options.teamKey, token: this.options.token?.load() ?? undefined });
    socket.onmessage = event => {
      if (socket !== this.socket) return;
      this.lastHeard = Date.now();
      if (event.data !== PONG) this.receive(JSON.parse(event.data as string) as DesignAnswer);
    };
    socket.onclose = event => { if (socket === this.socket) this.connectionLost(event.code); };
    // Node reports a refused connection here, then closes. Without a handler it would only be noise.
    socket.onerror = () => {};
    this.pingTimer = setInterval(() => this.checkAlive(), PING_EVERY_MS);
  }

  private checkAlive() {
    if (Date.now() - this.lastHeard > SILENCE_LIMIT_MS) return this.connectionLost();
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(PING);
  }

  private connectionLost(code?: number) {
    this.dropSocket();
    if (code === CLOSE_CODES.pageMissing || code === WRONG_KEY) return this.update({ status: 'missing' });
    const isBusy = code === CLOSE_CODES.pageBusy;
    this.update({ status: isBusy ? 'busy' : 'offline', loaded: this.state.loaded || isBusy });
    if (!this.isRunning) return;
    const backoff = Math.min(FIRST_RETRY_MS * 2 ** this.failures++, LONGEST_RETRY_MS);
    this.retryTimer = setTimeout(() => this.connect(), isBusy ? BUSY_RETRY_MS : backoff * (0.75 + Math.random() / 2));
  }

  private dropSocket() {
    const { socket } = this;
    this.socket = null;
    this.isReady = false;
    this.isJoining = false;
    clearInterval(this.pingTimer);
    socket?.close();
  }

  private receive(answer: DesignAnswer) {
    switch (answer.kind) {
      case 'welcome':
        this.hasJoined = answer.you !== null;
        return this.update({ team: answer.team });
      case 'joined':
        this.hasJoined = true;
        this.isJoining = false;
        this.options.token?.save(answer.token);
        return this.sendUnconfirmed();
      case 'join-refused':
        this.isJoining = false;
        for (const { ref } of this.state.pending) this.unconfirmed.delete(ref);
        return this.update({ pending: [], problem: answer.reason });
      case 'team':
        return this.update({ team: answer.team });
      case 'ready':
        this.isReady = true;
        this.failures = 0;
        this.update({ status: 'live', loaded: true });
        this.sendUnconfirmed();
        if (this.state.pending.length) this.join();
        for (const [designer, progress] of this.latestProgress) this.send({ kind: 'progress', designer, progress });
        return;
      case 'changes':
        for (const change of answer.changes) {
          this.bySeq.set(change.seq, change);
          this.unconfirmed.delete(change.ref);
        }
        return this.update({ changes: [...this.bySeq.values()].sort((a, b) => a.seq - b.seq), pending: this.state.pending.filter(({ ref }) => this.unconfirmed.has(ref)) });
      case 'progress': {
        const { team } = this.state;
        return this.update({ team: team && { ...team, progress: { ...team.progress, [answer.designer]: answer.progress } } });
      }
      case 'refused': {
        const change = answer.ref ? this.unconfirmed.get(answer.ref) : undefined;
        if (change && answer.retryAfterMs !== undefined) {
          setTimeout(() => { if (this.isReady && this.unconfirmed.has(change.ref)) this.send({ kind: 'change', ...change }); }, answer.retryAfterMs);
          return;
        }
        if (change) this.update({ pending: this.forget(change.ref), problem: 'designer' in change ? this.state.problem : answer.reason });
        this.options.onRefused?.(answer.reason);
      }
    }
  }

  private send(message: DesignMessage) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private update(part: Partial<DesignState>) {
    this.state = { ...this.state, ...part };
    for (const listener of this.listeners) listener();
  }
}
