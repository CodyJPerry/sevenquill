import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { PageConnection } from '../../src/client/sync';
import type { ClientMessage, ServerMessage } from '../../src/shared/messages';
import { MemoryStorage } from '../sync/helpers';

class FakeSocket {
  static readonly OPEN = 1;
  static latest: FakeSocket;
  readyState = 1;
  sent: ClientMessage[] = [];
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose?: (event: { code: number }) => void;
  constructor() { FakeSocket.latest = this; }
  send(text: string) { if (text !== 'ping') this.sent.push(JSON.parse(text)); }
  close() {}
  answer(message: ServerMessage) { this.onmessage!({ data: JSON.stringify(message) }); }
}

const me = { id: 'ana', name: 'Ana', pigment: 0, role: 'person' as const };
const setTitle = (value: string) => ({ type: 'set', section: 'header', field: 'title', value }) as const;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeSocket);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function connect() {
  const connection = new PageConnection({ pageId: 'p', socketAddress: 'ws://x', storage: new MemoryStorage() });
  connection.start();
  const socket = FakeSocket.latest;
  socket.onopen!();
  socket.answer({ kind: 'welcome', you: me, authors: [me], published: null });
  socket.answer({ kind: 'ready' });
  const sentTitles = () => socket.sent.flatMap(message => (message.kind === 'change' && message.draft.type === 'set' ? [message.draft.value] : []));
  const lastRef = () => (socket.sent.at(-1) as { ref: string }).ref;
  return { connection, socket, sentTitles, lastRef };
}

test('an edit told to wait is sent again before anything newer', () => {
  const { connection, socket, sentTitles, lastRef } = connect();
  connection.submit(setTitle('First'));
  connection.submit(setTitle('Second'));
  expect(sentTitles()).toEqual(['First']);
  socket.answer({ kind: 'refused', ref: lastRef(), reason: 'Slow down.', retryAfterMs: 5000 });
  vi.advanceTimersByTime(4999);
  expect(sentTitles()).toEqual(['First']);
  vi.advanceTimersByTime(1);
  expect(sentTitles()).toEqual(['First', 'First']);
  socket.answer({ kind: 'changes', changes: [{ ...setTitle('First'), ref: lastRef(), author: 'ana', seq: 1, at: 1 }] });
  expect(sentTitles()).toEqual(['First', 'First', 'Second']);
  connection.stop();
});

test('a refused edit is taken off the page, but its text is kept', () => {
  const { connection, socket, lastRef } = connect();
  connection.submit(setTitle('Too late'));
  socket.answer({ kind: 'refused', ref: lastRef(), reason: 'The page is full.' });
  expect(connection.getState().unsent).toEqual([]);
  expect(connection.getState().notices).toMatchObject([{ reason: 'The page is full.', text: 'Too late' }]);
  connection.stop();
});

test('a silent connection is treated as lost', () => {
  const { connection } = connect();
  vi.advanceTimersByTime(30_000);
  expect(connection.getState().status).toBe('offline');
  connection.stop();
});
