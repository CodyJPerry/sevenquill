import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { buildPage } from '../../src/shared/build-page';
import { TestServer, until } from './helpers';

const PORT = 8831;
const server = new TestServer(PORT);
const home = mkdtempSync(join(tmpdir(), 'sevenquill-agent-'));
beforeAll(() => server.start(), 60_000);
afterAll(async () => {
  await server.remove();
  rmSync(home, { recursive: true, force: true });
});

/** Runs the built connector exactly as Claude Code would. */
async function connect(pageId: string) {
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: ['connector/dist/server.mjs', `http://localhost:${PORT}/p/${pageId}`], env: { SEVENQUILL_HOME: home, PATH: process.env.PATH! } }));
  const use = async (name: string, input: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: input });
    return { text: (result.content as { text: string }[])[0]!.text, isError: result.isError === true };
  };
  return { client, use };
}

test('Claude Code edits live on its own labeled sheet, within the same limits', async () => {
  const pageId = await server.createPage(true);
  const ana = await server.joined(pageId, 'Ana');
  const agent = await connect(pageId);
  expect(ana.getState().authors.filter(({ role }) => role === 'agent'), 'connecting alone joins nobody').toEqual([]);
  expect((await agent.client.listTools()).tools.map(({ name }) => name).sort()).toEqual(['add_note', 'edit_line', 'move_section', 'read_page', 'remove_section']);

  const page = JSON.parse((await agent.use('read_page')).text) as { you: string; sections: { section: string; lines: { field: string; text: string }[] }[] };
  expect(page.you, 'the recorded Claude has the plain name').toBe('Claude 2');
  await until('Ana to see the agent', () => ana.getState().authors.some(({ role }) => role === 'agent'));
  const me = ana.getState().authors.find(({ role }) => role === 'agent')!.id;

  const before = ana.getState().stored.length;
  const editing = agent.use('edit_line', { section: 'stalls', field: 'title', text: 'Forty fires, forty stalls' });
  await until('Ana to see where the agent is writing', () => ana.getState().writing[me]?.field === 'title');
  expect((await editing).isError).toBe(false);
  expect((await agent.use('add_note', { below: 'stalls', title: 'Parking', body: 'Behind the mill.' })).isError).toBe(false);
  expect((await agent.use('move_section', { section: 'details', below: 'header' })).isError).toBe(false);
  expect((await agent.use('remove_section', { section: 'quote' })).isError).toBe(false);
  await until('all four changes', () => ana.getState().stored.length === before + 4);

  const { stored } = ana.getState();
  expect(stored.slice(before).every(({ author }) => author === me)).toBe(true);
  expect(buildPage(stored).order[1]).toBe('details');
  expect(buildPage(stored, change => change.author !== me), 'switching it off removes its work and nothing else').toEqual(buildPage(stored.slice(0, before)));

  const tooLong = await agent.use('edit_line', { section: 'header', field: 'title', text: 'x'.repeat(200) });
  expect(tooLong).toMatchObject({ isError: true });
  expect(tooLong.text).toContain('40');
  ana.setWriting({ section: 'header', field: 'body' });
  await expect.poll(async () => (await agent.use('read_page')).text, { timeout: 15_000 }).toContain('beingWrittenBy');
  expect((await agent.use('edit_line', { section: 'header', field: 'body', text: 'Mine now' })).text).toContain('Ana is writing');
  expect((await agent.use('remove_section', { section: 'header' })).isError).toBe(true);

  await agent.client.close();
  const again = await connect(pageId);
  expect(JSON.parse((await again.use('read_page')).text)).toMatchObject({ you: 'Claude 2' });
  await again.client.close();
  expect(statSync(join(home, readdirSync(home)[0]!)).mode & 0o077, 'only I can read the saved token').toBe(0);
  ana.stop();
}, 40_000);

test('a page that doesn’t exist gives the agent a clear answer', async () => {
  const agent = await connect('A'.repeat(22));
  expect(await agent.use('read_page')).toEqual({ isError: true, text: 'That page doesn’t exist, or it has expired.' });
  await agent.client.close();
}, 20_000);
