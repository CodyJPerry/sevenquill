import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BrowserStorage } from '../../src/client/saved-work';
import { PageConnection } from '../../src/client/sync';
import type { PublicContent, ServerMessage } from '../../src/shared/messages';

export const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export async function until(what: string, isTrue: () => boolean, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (!isTrue()) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for: ${what}`);
    await pause(5);
  }
}

/** Runs the real room locally, keeping its storage between restarts. */
export class TestServer {
  private process?: ChildProcess;
  private readonly storage = mkdtempSync(join(tmpdir(), 'sevenquill-sync-'));

  constructor(private readonly port: number, private readonly settings: Record<string, number> = {}) {}

  async start() {
    const args = ['wrangler', 'dev', '--config', 'tests/sync/wrangler.jsonc', '--port', String(this.port), '--inspector-port', String(this.port + 100), '--persist-to', this.storage];
    for (const [name, value] of Object.entries(this.settings)) args.push('--var', `${name}:${value}`);
    let output = '';
    this.process = spawn('npx', args, { detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
    this.process.stdout!.on('data', data => (output += data));
    this.process.stderr!.on('data', data => (output += data));
    for (let attempt = 0; attempt < 150 && this.process.exitCode === null; attempt++) {
      try {
        await fetch(`http://localhost:${this.port}/`);
        return;
      } catch {
        await pause(200);
      }
    }
    throw new Error(`The test server did not start:\n${output}`);
  }

  /** Stops it with no chance to tidy up, like a crash. */
  async kill() {
    const child = this.process;
    this.process = undefined;
    if (!child?.pid || child.exitCode !== null) return;
    const exited = new Promise(resolve => child.once('exit', resolve));
    process.kill(-child.pid, 'SIGKILL');
    await exited;
    await pause(500);
  }

  async remove() {
    await this.kill();
    rmSync(this.storage, { recursive: true, force: true });
  }

  /** The public page's content, or null when nothing is published there. */
  async livePage(publicId: string): Promise<PublicContent | null> {
    const response = await fetch(`http://localhost:${this.port}/api/live/${publicId}`);
    return response.ok ? ((await response.json()) as PublicContent) : null;
  }

  async createPage(withRecording = false): Promise<string> {
    const response = await fetch(`http://localhost:${this.port}/api/pages${withRecording ? '?recorded' : ''}`, { method: 'POST' });
    return ((await response.json()) as { pageId: string }).pageId;
  }

  socketAddress = (pageId: string) => `ws://localhost:${this.port}/api/pages/${pageId}/socket`;

  /** The app's own connection code, with its own browser storage. */
  browser(pageId: string, storage = new MemoryStorage()): PageConnection {
    return new PageConnection({ pageId, socketAddress: this.socketAddress(pageId), storage });
  }

  async joined(pageId: string, name: string, storage?: MemoryStorage): Promise<PageConnection> {
    const browser = this.browser(pageId, storage);
    browser.start();
    browser.join(name);
    await until(`${name} to join`, () => browser.getState().me !== null);
    return browser;
  }
}

export class MemoryStorage implements BrowserStorage {
  private readonly items = new Map<string, string>();
  get length() { return this.items.size; }
  key = (index: number) => [...this.items.keys()][index] ?? null;
  getItem = (key: string) => this.items.get(key) ?? null;
  setItem = (key: string, value: string) => void this.items.set(key, value);
  removeItem = (key: string) => void this.items.delete(key);
}

/** A bare connection that can send anything, for testing what a dishonest browser could do. */
export class RawSocket {
  readonly received: ServerMessage[] = [];
  closeCode: number | null = null;
  private readonly socket: WebSocket;
  private readonly opened: Promise<void>;

  constructor(address: string) {
    this.socket = new WebSocket(address);
    this.opened = new Promise(resolve => (this.socket.onopen = () => resolve()));
    this.socket.onmessage = event => void this.received.push(JSON.parse(event.data as string));
    this.socket.onclose = event => void (this.closeCode = event.code);
  }

  async send(message: unknown) {
    await this.opened;
    this.socket.send(typeof message === 'string' ? message : JSON.stringify(message));
  }

  async next<K extends ServerMessage['kind']>(kind: K): Promise<Extract<ServerMessage, { kind: K }>> {
    await until(`a "${kind}" message`, () => this.received.some(message => message.kind === kind));
    const index = this.received.findIndex(message => message.kind === kind);
    return this.received.splice(index, 1)[0] as Extract<ServerMessage, { kind: K }>;
  }

  close() { this.socket.close(); }
}
