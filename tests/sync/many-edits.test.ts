import { afterAll, beforeAll, expect, test } from 'vitest';
import type { PageConnection } from '../../src/client/sync';
import { aboveSpotBelow, buildPage } from '../../src/shared/build-page';
import type { ChangeDraft } from '../../src/shared/changes';
import { MemoryStorage, pause, TestServer, until } from './helpers';

// Three simulated people edit far faster than real ones, so only this file raises the rate limit.
const server = new TestServer(8791, { CHANGES_PER_MINUTE: 100_000 });
beforeAll(() => server.start(), 60_000);
afterAll(() => server.remove());

const LINES = [['header', 'title'], ['header', 'body'], ['stalls', 'stall1'], ['details', 'when']] as const;
const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]!;

const stored = (browser: PageConnection) => browser.getState().stored;
const settled = (browsers: PageConnection[], count: number) =>
  until(`${count} changes everywhere`, () => browsers.every(browser => stored(browser).length === count && browser.getState().unsent.length === 0), 30_000);

function expectSamePages(browsers: PageConnection[]) {
  const authors = browsers[0]!.getState().authors.map(author => author.id);
  for (const hidden of [null, ...authors]) {
    const pages = browsers.map(browser => buildPage(stored(browser), change => change.author !== hidden));
    for (const page of pages) expect(page).toEqual(pages[0]);
  }
}

function randomDraft(browser: PageConnection, label: string): ChangeDraft {
  const { order } = buildPage([...stored(browser), ...browser.getState().unsent]);
  const roll = Math.random();
  if (roll < 0.1) return { type: 'add', section: crypto.randomUUID(), text: { title: label, body: 'A note' }, above: aboveSpotBelow(order, pick(order)) };
  if (roll < 0.2) {
    const section = pick(['stalls', 'quote', 'details']);
    const others = order.filter(id => id !== section);
    return { type: 'move', section, above: aboveSpotBelow(others, pick(others)) };
  }
  if (roll < 0.22) return { type: 'remove', section: 'quote' };
  const [section, field] = pick(LINES);
  return { type: 'set', section, field, value: label };
}

test('three people, dropped connections, a crash and a late arrival all end with the same page', async () => {
  const pageId = await server.createPage();
  const people = await Promise.all(['Ana', 'Ben', 'Cy'].map(name => server.joined(pageId, name)));
  const connected = new Map(people.map(person => [person, true]));

  let edits = 0;
  let drops = 0;
  const lastTitleBy = new Map<PageConnection, string>();
  for (let i = 0; i < 300; i++) {
    const person = pick(people);
    if (Math.random() < 0.1) {
      if (connected.get(person)) { person.stop(); drops++; } else person.start();
      connected.set(person, !connected.get(person));
      continue;
    }
    const draft = randomDraft(person, `edit ${i}`);
    if (draft.type === 'set' && draft.field === 'title') lastTitleBy.set(person, draft.value);
    person.submit(draft);
    edits++;
    if (i % 10 === 0) await pause(15);
  }
  people.forEach(person => person.start());
  await settled(people, edits);

  expect(stored(people[0]!).map(change => change.seq)).toEqual(Array.from({ length: edits }, (_, i) => i + 1));
  expect(new Set(stored(people[0]!).map(change => change.ref)).size).toBe(edits);
  expectSamePages(people);

  // Check the page itself, not only that everyone agrees on it.
  const [ana, ben] = people as [PageConnection, PageConnection, PageConnection];
  expect([...lastTitleBy.values()]).toContain(buildPage(stored(ana)).sections.header!.fields.title);
  for (const [person, title] of lastTitleBy) {
    const onlyTheirs = buildPage(stored(ana), change => change.author === person.getState().me!.id);
    expect(onlyTheirs.sections.header!.fields.title).toBe(title);
  }

  // Crash the server, edit while it is down, then bring it back.
  await server.kill();
  await until('everyone to notice', () => people.every(person => person.getState().status === 'offline'));
  ben.submit({ type: 'set', section: 'header', field: 'title', value: 'Written while the server was down' });
  await server.start();
  const late = server.browser(pageId);
  late.start();
  await settled([...people, late], edits + 1);
  expectSamePages([...people, late]);
  expect(buildPage(stored(late)).sections.header!.fields.title).toBe('Written while the server was down');

  console.log(`${edits} edits and ${drops} dropped connections: everyone matches, with every layer on and with each one hidden`);
  [...people, late].forEach(person => person.stop());
}, 90_000);

test('an unsent edit survives closing the browser, and is stored once', async () => {
  const pageId = await server.createPage();
  const storage = new MemoryStorage();
  const before = await server.joined(pageId, 'Ana', storage);
  const { id } = before.getState().me!;
  before.stop();
  before.submit({ type: 'set', section: 'header', field: 'title', value: 'Typed offline' });

  // Two tabs reopen with the same saved work, so both try to send it.
  const tabs = [server.browser(pageId, storage), server.browser(pageId, storage)];
  tabs.forEach(tab => tab.start());
  await settled(tabs, 1);
  await pause(200);
  expect(stored(tabs[0]!)).toHaveLength(1);
  expect(stored(tabs[0]!)[0]).toMatchObject({ author: id, value: 'Typed offline' });
  expect(tabs[1]!.getState().me!.id).toBe(id);
  tabs.forEach(tab => tab.stop());
}, 30_000);
