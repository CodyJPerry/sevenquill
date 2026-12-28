import { readdirSync, readFileSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import { extname, join } from 'node:path';
import { LIMITS } from '../src/shared/limits';
import { REQUEST_LENGTH, tidy } from '../src/shared/mix/designers';
import { askClaude, signedInEmail } from './claude';
import { Problem, Studio } from './studio';
import { readCandidate, spreadLooks } from './team';

const PORT = Number(process.env.PORT ?? 5220);
const TEAM_SIZES = [3, 6, 12];
const LONGEST_BODY = 60_000;
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; font-src 'self' data:; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store',
};

/** Read once, so starting a second copy, which rebuilds these files, can't blank the first. */
const screens = new Map<string, Buffer>(['', 'assets'].flatMap(folder => {
  const from = join(import.meta.dirname, 'screens', folder);
  return readdirSync(from).filter(name => TYPES[extname(name)]).map(name => [`/${join(folder, name)}`, readFileSync(join(from, name))] as const);
}));

const site = readSite(process.argv[2] ?? 'http://localhost:5173');
if (!site) {
  console.error('Give the address of a Sevenquill site, like this:\n  npm run designers -- http://localhost:5173');
  process.exit(1);
}
const email = signedInEmail();
if (!email) console.warn('Claude Code didn’t say who is signed in, so pages can’t be checked for your name.');
const studio = new Studio(site, askClaude, email);

/** Plain http is only for this computer, because the team key travels over this connection. */
function readSite(address: string): string | null {
  if (!URL.canParse(address)) return null;
  const { protocol, hostname, origin } = new URL(address);
  return protocol === 'https:' || (protocol === 'http:' && ['localhost', '127.0.0.1'].includes(hostname)) ? origin : null;
}

async function readBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  let body = '';
  for await (const part of request) if ((body += part).length > LONGEST_BODY) throw new Problem('That was too long.');
  try {
    const parsed: unknown = JSON.parse(body);
    if (typeof parsed === 'object' && parsed !== null) return parsed as Record<string, unknown>;
  } catch { /* Answered below. */ }
  throw new Problem('That could not be read.');
}

function readRequest(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > REQUEST_LENGTH) throw new Problem(`Describe your page in up to ${REQUEST_LENGTH} characters.`);
  return tidy(raw, REQUEST_LENGTH);
}

async function act(path: string, body: Record<string, unknown>, signal: AbortSignal): Promise<unknown> {
  const team = (Array.isArray(body.team) ? body.team : []).slice(0, LIMITS.designersPerPage).map(readCandidate).filter(designer => designer !== null);
  if (path === '/team') {
    const count = team.length ? 1 : Number(body.count);
    if (!team.length && !TEAM_SIZES.includes(count)) throw new Problem('Choose 3, 6 or 12 designers.');
    return { team: await studio.cast(readRequest(body.request), count, team, readCandidate(body.turnedDown), signal) };
  }
  if (path === '/build') {
    if (!team.length) throw new Problem('There is no team yet.');
    return { link: await studio.build(readRequest(body.request), spreadLooks(team)) };
  }
  if (path === '/change') studio.change(String(body.designer), readRequest(body.wish));
  else studio.stop();
  return studio.state();
}

const server = createServer(async (request, response) => {
  const json = (value: unknown, status = 200) => void response.writeHead(status, { ...HEADERS, 'Content-Type': 'application/json' }).end(JSON.stringify(value));
  // Only these screens may start designers. Another website open in the same browser fails one of these two checks.
  if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(request.headers.host ?? '')) return void response.writeHead(403).end();
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  if (request.method === 'POST') {
    if (request.headers.origin !== `http://${request.headers.host}`) return json({ problem: 'Not allowed.' }, 403);
    if (!['/team', '/build', '/change', '/stop'].includes(pathname)) return json(null, 404);
    const left = new AbortController();
    response.on('close', () => left.abort());
    try {
      return json(await act(pathname, await readBody(request), left.signal));
    } catch (error) {
      if (!(error instanceof Problem) && !left.signal.aborted) console.error(error);
      return json({ problem: error instanceof Error ? error.message : 'Something went wrong.' }, error instanceof Problem ? 400 : 500);
    }
  }
  if (pathname === '/state') return json(studio.state());
  const path = pathname === '/' ? '/index.html' : pathname;
  const screen = screens.get(path);
  if (!screen) return void response.writeHead(404).end();
  response.writeHead(200, { ...HEADERS, 'Content-Type': TYPES[extname(path)] }).end(screen);
});

server.on('error', (error: NodeJS.ErrnoException) => {
  console.error(error.code === 'EADDRINUSE' ? `Port ${PORT} is in use. The designers may already be running at http://localhost:${PORT}` : error);
  process.exit(1);
});
server.listen(PORT, '127.0.0.1', () => console.log(`Open http://localhost:${PORT} to choose your designers.\nTheir pages go to ${site}`));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => { studio.close(); process.exit(0); });
