const HEADING = /^=== *([\w:-]+) *$/gm;
const clean = (body: string) => body.replace(/^\s*```\w*\n|\n```\s*$/g, '').trim();

/** Splits a reply into its "=== name" sections. While it's still being written, `writing` is the one that isn't finished. */
export function sections(text: string, isDone: boolean): { finished: Map<string, string>; writing: { name: string; body: string } | null } {
  const headings = [...text.matchAll(HEADING)];
  const all = headings.map((heading, i) => ({ name: heading[1]!, body: text.slice(heading.index + heading[0].length, headings[i + 1]?.index ?? text.length) }));
  const writing = isDone ? null : (all.pop() ?? null);
  return { finished: new Map(all.map(({ name, body }) => [name, clean(body)])), writing };
}
