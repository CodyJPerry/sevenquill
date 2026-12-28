import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type Ask = (question: { system: string; input: string; onLine: (line: unknown) => void; signal?: AbortSignal }) => Promise<{ cost: number }>;

const LONGEST_MS = 120_000;

/**
 * Asks headless Claude Code, on the plan of whoever is signed in here. It gets no tools, settings, plugins or saved session,
 * so all it can do is write. Calls onLine with each JSON line as soon as it's complete, or null for one that can't be read.
 */
export const askClaude: Ask = ({ system, input, onLine, signal }) => {
  // An empty folder, so it finds no project files or instructions.
  const cwd = join(tmpdir(), 'sevenquill-designers');
  mkdirSync(cwd, { recursive: true });
  const args = ['-p', '--model', 'haiku', '--effort', 'low', '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--disable-slash-commands', '--no-session-persistence', '--system-prompt', system, '--output-format', 'stream-json', '--include-partial-messages', '--verbose'];
  const timeUp = AbortSignal.timeout(LONGEST_MS);
  return new Promise((resolve, reject) => {
    const child = spawn('claude', args, { cwd, stdio: ['pipe', 'pipe', 'pipe'], signal: signal ? AbortSignal.any([signal, timeUp]) : timeUp });
    let events = '', text = '', errors = '', cost = 0, heardAnything = false;
    let failure: string | null = null;
    const take = (line: string) => {
      if (!line.trim().startsWith('{')) return;
      heardAnything = true;
      let parsed: unknown = null;
      try { parsed = JSON.parse(line); } catch { /* A broken line counts as an unusable one. */ }
      onLine(parsed);
    };
    const readEvent = (raw: string) => {
      let event;
      try { event = JSON.parse(raw); } catch { return; }
      if (event.type === 'stream_event' && event.event?.delta?.type === 'text_delta') {
        const lines = (text + event.event.delta.text).split('\n');
        text = lines.pop()!;
        lines.forEach(take);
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
      reject(timeUp.aborted ? new Error('Claude Code took too long.') : error);
    });
    child.on('close', () => {
      readEvent(events);
      take(text);
      if (failure || !heardAnything) reject(new Error(failure ?? (errors.trim().slice(0, 300) || 'Nothing usable came back.')));
      else resolve({ cost });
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
