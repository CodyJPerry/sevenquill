// Lets Claude Code join a page: npm run connect -- <the page's editing link>
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const link = process.argv[2] ?? '';
if (!/^https?:\/\/[^/]+\/p\/[A-Za-z0-9_-]{22}\/?$/.test(link)) {
  console.error('Add the page’s editing link, like this:\n  npm run connect -- https://example.com/p/…');
  process.exit(1);
}

await build({ configFile: fileURLToPath(new URL('./vite.config.ts', import.meta.url)) });
const server = fileURLToPath(new URL('./dist/server.mjs', import.meta.url));
const run = args => spawnSync('claude', args, { encoding: 'utf8' });
// One page at a time, so connecting to another page replaces the last one.
run(['mcp', 'remove', '--scope', 'local', 'sevenquill']);
const added = run(['mcp', 'add', '--scope', 'local', 'sevenquill', '--', process.execPath, server, link]);
if (added.status !== 0) {
  console.error(added.error ? 'Claude Code wasn’t found. Install it, then run this again.' : added.stderr);
  process.exit(1);
}
console.log('Claude Code can join the page. Start a new "claude" session in this folder and ask it to read the page.');
