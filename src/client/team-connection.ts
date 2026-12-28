import type { AppPlan, Doing } from '../shared/blueprint/changes';
import type { Choice, Made } from '../shared/blueprint/made-app';
import { CLOSE_CODES, PING, PONG } from '../shared/messages';
import type { Profile, Progress } from '../shared/mix/designers';
import { type Stored, type Team, type TeamAnswer, type TeamMessage, WRONG_KEY } from '../shared/team-messages';

export type TeamState<TeamDraft, PersonDraft> = {
  status: 'connecting' | 'live' | 'offline' | 'busy' | 'missing';
  /** False until everything stored has arrived once. */
  loaded: boolean;
  team: Team | null;
  /** What everyone is designing. Only app pages have one. */
  plan: AppPlan | null;
  /** What each designer is doing this second, by designer. The planner's is under an empty name. */
  doing: Record<string, Doing>;
  /** Stored changes, in the server's order. */
  changes: Stored<TeamDraft | PersonDraft>[];
  /** What this person did that the server hasn't confirmed. Shown at once, after everything stored. */
  pending: (PersonDraft & { ref: string; author: string })[];
  /** Where this page's finished app is, once someone has finished it. */
  made: Made | null;
  /** How finishing it is going, for whoever asked. */
  finishing: { state: 'idle' | 'sending' } | { state: 'done'; made: Made } | { state: 'failed'; reason: string };
  /** The last thing the server turned down, in its words. */
  problem: string | null;
};

export type ConnectionOptions = {
  socketAddress: string;
  /** Only the helper that made the page has one. */
  teamKey?: string;
  onRefused?: (reason: string) => void;
  /** Where this browser keeps the token that proves who it is on this page. */
  token?: { load: () => string | null; save: (token: string) => void };
};
type Unconfirmed<TeamDraft, PersonDraft> = { ref: string; designer: string; draft: TeamDraft } | { ref: string; draft: PersonDraft };

const PING_EVERY_MS = 10_000;
const SILENCE_LIMIT_MS = 25_000;
const FIRST_RETRY_MS = 400;
const LONGEST_RETRY_MS = 8_000;
const BUSY_RETRY_MS = 15_000;

/** Keeps one page made by a team in step with its room, for a browser watching or mixing it, or for the helper filling it. It knows nothing about React. */
export class TeamConnection<TeamDraft extends object, PersonDraft extends object> {
  private state: TeamState<TeamDraft, PersonDraft> = { status: 'connecting', loaded: false, team: null, plan: null, doing: {}, changes: [], pending: [], made: null, finishing: { state: 'idle' }, problem: null };
  private readonly listeners = new Set<() => void>();
  private readonly bySeq = new Map<number, Stored<TeamDraft | PersonDraft>>();
  /** Sent again after every reconnection. The `ref` makes that harmless. */
  private readonly unconfirmed = new Map<string, Unconfirmed<TeamDraft, PersonDraft>>();
  private readonly latestProgress = new Map<string, Progress>();
  /** Sent again after a reconnection. Finishing twice only updates the same link. */
  private unfinished: { name: string; choice: Choice } | null = null;
  private unsentPlan: AppPlan | null = null;
  private socket: WebSocket | null = null;
  private isRunning = false;
  private isReady = false;
  private hasJoined = false;
  private isJoining = false;
  private failures = 0;
  private lastHeard = 0;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private pingTimer?: ReturnType<typeof setInterval>;

  constructor(private readonly options: ConnectionOptions) {}

  getState = (): TeamState<TeamDraft, PersonDraft> => this.state;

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
  async until(isTrue: (state: TeamState<TeamDraft, PersonDraft>) => boolean, timeoutMs = 10_000): Promise<TeamState<TeamDraft, PersonDraft>> {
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

  /** Gives everyone the same thing to design. Sent again after a dropped connection until the page has it. */
  async setPlan(plan: AppPlan): Promise<void> {
    this.unsentPlan = plan;
    if (this.isReady) this.send({ kind: 'plan', ...plan });
    await this.until(state => state.plan !== null);
  }

  /** Shows everyone what's happening right now. Nothing is lost if it doesn't arrive. */
  tell(doing: Doing) {
    if (this.isReady) this.send({ kind: 'doing', doing });
  }

  /** Resolves once everything handed over has been stored or refused. */
  async settled(timeoutMs = 20_000): Promise<void> {
    if (!this.unconfirmed.size) return;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => { unsubscribe(); reject(new Error('The page didn’t answer in time.')); }, timeoutMs);
      const unsubscribe = this.subscribe(() => { if (this.unconfirmed.size) return; clearTimeout(timer); unsubscribe(); resolve(); });
    });
  }

  /** Adds to one designer's sheet. */
  submit(designer: string, draft: TeamDraft) {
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

  /** Gives the app a name and its own link. */
  finish(name: string, choice: Choice) {
    this.unfinished = { name, choice };
    this.update({ finishing: { state: 'sending' } });
    this.sendUnfinished();
  }
  private sendUnfinished() {
    if (!this.unfinished || !this.isReady) return;
    if (this.hasJoined) this.send({ kind: 'finish', ...this.unfinished });
    else this.join();
  }
  private finishFailed(reason: string) {
    this.unfinished = null;
    this.update({ finishing: { state: 'failed', reason } });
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
      if (event.data !== PONG) this.receive(JSON.parse(event.data as string) as TeamAnswer<TeamDraft | PersonDraft>);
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

  private receive(answer: TeamAnswer<TeamDraft | PersonDraft>) {
    switch (answer.kind) {
      case 'welcome':
        this.hasJoined = answer.you !== null;
        // The plan never changes, so the first copy is kept and nothing redraws after a dropped connection.
        return this.update({ team: answer.team, plan: this.state.plan ?? answer.plan ?? null, made: answer.made ?? null });
      case 'joined':
        this.hasJoined = true;
        this.isJoining = false;
        this.options.token?.save(answer.token);
        this.sendUnconfirmed();
        return this.sendUnfinished();
      case 'join-refused':
        this.isJoining = false;
        for (const { ref } of this.state.pending) this.unconfirmed.delete(ref);
        if (this.unfinished) this.finishFailed(answer.reason);
        return this.update({ pending: [], problem: answer.reason });
      case 'made':
        if (answer.isYours) this.unfinished = null;
        return this.update({ made: answer.made, ...(answer.isYours ? { finishing: { state: 'done', made: answer.made } } : {}) });
      case 'finish-refused':
        return this.finishFailed(answer.reason);
      case 'team':
        return this.update({ team: answer.team });
      case 'plan':
        return this.update({ plan: { blueprint: answer.blueprint, program: answer.program } });
      case 'doing':
        return this.update({ doing: { ...this.state.doing, [answer.doing.designer ?? '']: answer.doing } });
      case 'ready':
        this.isReady = true;
        this.failures = 0;
        this.update({ status: 'live', loaded: true });
        if (this.unsentPlan && !this.state.plan) this.send({ kind: 'plan', ...this.unsentPlan });
        this.sendUnconfirmed();
        if (this.state.pending.length) this.join();
        this.sendUnfinished();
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

  private send(message: TeamMessage<TeamDraft, PersonDraft>) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private update(part: Partial<TeamState<TeamDraft, PersonDraft>>) {
    this.state = { ...this.state, ...part };
    for (const listener of this.listeners) listener();
  }
}
