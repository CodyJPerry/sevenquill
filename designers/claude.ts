import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type Question = { system: string; input: string; /** Gets everything written so far, each time there's more. */ onText?: (text: string) => void; signal?: AbortSignal };
export type Ask = (question: Question) => Promise<{ text: string; cost: number }>;

const MODEL = 'sonnet';
const LONGEST_MS = 300_000;

/** Asks headless Claude Code, on the plan of whoever is signed in here. It gets no tools, settings, plugins or saved session, so all it can do is write. */
export const askClaude: Ask = ({ system, input, onText, signal }) => {
  // An empty folder, so it finds no project files or instructions.
  const cwd = join(tmpdir(), 'sevenquill-designers');
  mkdirSync(cwd, { recursive: true });
  const args = ['-p', '--model', MODEL, '--effort', 'low', '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--disable-slash-commands', '--no-session-persistence', '--system-prompt', system, '--output-format', 'stream-json', '--include-partial-messages', '--verbose'];
  const timeUp = AbortSignal.timeout(LONGEST_MS);
  return new Promise((resolve, reject) => {
    const child = spawn('claude', args, { cwd, stdio: ['pipe', 'pipe', 'pipe'], signal: signal ? AbortSignal.any([signal, timeUp]) : timeUp });
    let events = '', text = '', errors = '', cost = 0;
    let failure: string | null = null;
    const readEvent = (raw: string) => {
      let event;
      try { event = JSON.parse(raw); } catch { return; }
      if (event.type === 'stream_event' && event.event?.delta?.type === 'text_delta') {
        text += event.event.delta.text;
        onText?.(text);
      }
      if (event.type === 'result') {
        cost = Number(event.total_cost_usd ?? 0);
        if (event.is_error) failure = String(event.result ?? 'Claude Code stopped early.').slice(0, 300);
      }
    };
    child.stdout.setEncoding('utf8').on('data', (data: string) => {
      const complete = (events + data).split('\n');
      events = complete.pop()!;
      complete.forEach(readEvent);
    });
    child.stderr.setEncoding('utf8').on('data', (data: string) => (errors += data));
    child.stdin.on('error', () => {});
    child.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return reject(new Error('Claude Code wasn’t found on this computer.'));
      reject(timeUp.aborted ? new Error('Claude Code took too long.') : signal?.aborted ? new Error('Stopped.') : error);
    });
    child.on('close', () => {
      readEvent(events);
      if (failure || !text.trim()) reject(new Error(failure ?? (errors.trim().slice(0, 300) || 'Nothing usable came back.')));
      else resolve({ text, cost });
    });
    child.stdin.end(input);
  });
};

/** The email address Claude Code is signed in with, or an empty string. It stays on this computer. */
export function signedInEmail(): string {
  try {
    return String(JSON.parse(execFileSync('claude', ['auth', 'status'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })).email ?? '');
  } catch {
    return '';
  }
}
