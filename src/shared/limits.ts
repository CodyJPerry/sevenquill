/** Every limit in one place. The server enforces them; the browser uses them to explain. */
export const LIMITS = {
  connectionsPerPage: 8,
  authorsPerPage: 12,
  changesPerPage: 1000,
  textLength: 500,
  nameLength: 24,
  changesPerMinute: 60,
  /** What a browser sends. */
  cursorsPerSecond: 10,
  /** What the server passes on. Slightly higher, because network delays can bunch messages together. */
  cursorsPerSecondAccepted: 15,
  messageLength: 64_000,
} as const;
