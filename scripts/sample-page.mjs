// Makes a page with three people's changes of every kind, for trying the layer switches.
// Start the app with `npm run dev`, then run `npm run sample`, or add another address after `--`.
import { runnerImport } from 'vite';

const address = (process.argv[2] ?? 'http://localhost:5173').replace(/\/$/, '');
const { module } = await runnerImport('./src/client/sync.ts', { configFile: false, logLevel: 'error' });

const response = await fetch(`${address}/api/pages`, { method: 'POST' }).catch(() => null);
if (!response?.ok) {
  console.error(`Nothing answered at ${address}. Start the app with "npm run dev" first.`);
  process.exit(1);
}
const { pageId } = await response.json();

const connections = [];

async function join(name) {
  const items = new Map();
  const storage = {
    get length() { return items.size; },
    key: index => [...items.keys()][index] ?? null,
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: key => items.delete(key),
  };
  const connection = new module.PageConnection({ pageId, socketAddress: `${address.replace(/^http/, 'ws')}/api/pages/${pageId}/socket`, storage });
  connections.push(connection);
  connection.start();
  connection.join(name);
  await until(connection, state => state.me !== null);
  return connection;
}

function until(connection, isDone) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The page room did not answer in time.')), 10_000);
    const check = () => {
      if (!isDone(connection.getState())) return;
      clearTimeout(timer);
      stop();
      resolve();
    };
    const stop = connection.subscribe(check);
    check();
  });
}

let count = 0;
/** Waits for each change to reach everyone, so the order is always the same. */
async function change(person, draft) {
  person.submit(draft);
  count += 1;
  await Promise.all(connections.map(connection => until(connection, state => state.stored.length === count)));
}

const ana = await join('Ana');
const ben = await join('Ben');
const cy = await join('Cy');
const [anasNote, bensNote] = [crypto.randomUUID(), crypto.randomUUID()];
const set = (section, field, value) => ({ type: 'set', section, field, value });

await change(ana, set('header', 'title', 'The Ember Fair'));
await change(ana, set('header', 'scene', 'night'));
await change(ana, { type: 'add', section: anasNote, text: { title: 'Bring a lantern', body: 'We switch off the street lights at six.' }, above: ['header'] });
await change(ben, { type: 'add', section: bensNote, text: { title: 'Dress warmly', body: 'It gets cold by the river.' }, above: [anasNote, 'header'] });
await change(ben, { type: 'move', section: 'quote', above: [anasNote, 'header'] });
await change(cy, set(anasNote, 'title', 'Bring a lantern, leave with a light'));
await change(ben, set('header', 'title', 'One night, forty fires'));
await change(ana, set('details', 'when', 'Saturday, dusk until midnight'));
await change(cy, { type: 'remove', section: 'details' });
await change(ben, set('details', 'price', 'Two coins'));
connections.forEach(connection => connection.stop());

console.log(`
Sample page: ${address}/p/${pageId}

Things to try:
- Switch Ana off. Ben's note and the quote he moved should stay near the top, and Cy's edit should wait for Ana's note.
- Switch off Ben's title. Ana's title should come back.
- Switch off Cy's removal. The details section should return with Ana's hours and Ben's price.
`);
process.exit(0);
