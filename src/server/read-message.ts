import { LIMITS } from '../shared/limits';

/** One message from a connection, or null if it's too long or isn't an object. Its contents are still unchecked. */
export function readMessage(raw: string | ArrayBuffer): Record<string, unknown> | null {
  if (typeof raw !== 'string' || raw.length > LIMITS.messageLength) return null;
  try {
    const message: unknown = JSON.parse(raw);
    return typeof message === 'object' && message !== null ? (message as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
