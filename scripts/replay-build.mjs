// Replays a team that really built an app earlier, at about the speed it happened, without running any AI.
// Start the app with `npm run dev`, then run `npm run replay`. Add `lantern-clay` for a website, or another address, after `--`.
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { runnerImport } from 'vite';

const given = process.argv.slice(2);
const address = (given.find(word => word.startsWith('http')) ?? 'http://localhost:5173').replace(/\/$/, '');
const sample = given.find(word => /^[a-z-]+$/.test(word) && !word.startsWith('-')) ?? 'pingbench';
const speed = Number(given.find(word => word.startsWith('--speed='))?.slice(8)) || 1;
const TELL_EVERY_MS = 250, LETTERS_PER_SECOND = 330;

const text = await readFile(new URL(`../samples/${sample}.json`, import.meta.url), 'utf8').catch(() => null);
if (!text) { console.error(`There’s no sample called ${sample}.`); process.exit(1); }
const { blueprint, program, designs } = JSON.parse(text);
const { module } = await runnerImport('./src/client/apps/app-connection.ts', { configFile: false, logLevel: 'error' });
const response = await fetch(`${address}/api/apps`, { method: 'POST' }).catch(() => null);
if (!response?.ok) { console.error(`Nothing answered at ${address}. Start the app with "npm run dev" first.`); process.exit(1); }
const { pageId, teamKey } = await response.json();

const team = new module.AppConnection({ socketAddress: `${address.replace(/^http/, 'ws')}/api/apps/${pageId}/socket`, teamKey });
team.start();
const { designers } = await team.register(blueprint.about, designs.map(({ name, style }) => ({ name, style, view: `You believe in ${style}.` })));
console.log(`Open this page to watch:\n${address}/a/${pageId}`);
if (process.stdin.isTTY) {
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  await ask.question('Press Enter when it’s open.');
  ask.close();
} else await pause(3000);

function pause(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
/** Hands over a longer and longer beginning of the text, the way it was once written. */
async function write(whole, say) {
  const step = Math.ceil((LETTERS_PER_SECOND * speed * TELL_EVERY_MS) / 1000);
  for (let end = step; end < whole.length + step; end += step) { say(whole.slice(0, end)); await pause(TELL_EVERY_MS); }
}

await write(`=== blueprint\n${JSON.stringify(blueprint)}\n=== program\n${program}`, writing => team.tell({ designer: null, step: 'planning', part: null, text: writing }));
await team.setPlan({ blueprint, program });
await Promise.all(designs.map(async ({ look, shell, parts }, i) => {
  const { id } = designers[i];
  team.setProgress(id, 'working');
  await pause((1500 + i * 900) / speed);
  team.submit(id, { type: 'look', look });
  await pause(1200 / speed);
  team.submit(id, { type: 'shell', css: shell });
  for (const { id: part } of blueprint.parts) {
    await write(parts[part], writing => team.tell({ designer: id, step: 'drawing', part, text: writing }));
    team.submit(id, { type: 'part', part, html: parts[part] });
  }
  team.setProgress(id, 'done');
}));
await team.settled();
team.stop();
console.log('Finished. The page stays, and you can use and mix the designs.');
