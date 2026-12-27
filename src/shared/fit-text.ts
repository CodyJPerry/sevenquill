/** Turns pasted or typed text into one plain line. */
export const toOneLine = (text: string) => text.replace(/\s+/g, ' ');

/** Keeps the first `room` characters, without cutting an emoji in half. */
export function clip(text: string, room: number): string {
  if (text.length <= room) return text;
  const kept = text.slice(0, Math.max(0, room));
  const endsMidCharacter = /[\ud800-\udbff]$/.test(kept);
  return endsMidCharacter ? kept.slice(0, -1) : kept;
}
