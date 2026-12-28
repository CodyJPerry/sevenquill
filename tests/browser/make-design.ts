import { DesignConnection } from '../../src/client/design/connection';
import { CATALOG, LOOKS } from '../../src/shared/mix/catalog';
import type { AgentDraft, BlockKind } from '../../src/shared/mix/changes';

const KINDS: BlockKind[] = ['header', 'story', 'steps', 'prices', 'promise', 'contact'];

/** A block that says whose it is, in the first layout that isn't the same for everyone. */
function blockBy(name: string, kind: BlockKind, i: number): AgentDraft {
  const { layouts, lines, items } = CATALOG[kind];
  const written = Object.entries(lines).map(([line, most]) => [line, `${name} ${kind} ${line}`.slice(0, most)]);
  const listed = Array.from({ length: items?.least ?? 0 }, (_, n) => Object.entries(items!.lines).map(([part, most]) => [`item${n + 1}${part}`, `${part} ${n + 1}`.slice(0, most)])).flat();
  return { type: 'block', kind, layout: layouts[i % layouts.length]!, words: Object.fromEntries([...written, ...listed]) };
}

/** Fills a designer page the way the helper does, without running any AI. Returns its address. */
export async function makeDesign(site: string, names: readonly string[]): Promise<string> {
  const { pageId, teamKey } = (await (await fetch(`${site}/api/designs`, { method: 'POST' })).json()) as { pageId: string; teamKey: string };
  const team = new DesignConnection({ socketAddress: `${site.replace(/^http/, 'ws')}/api/designs/${pageId}/socket`, teamKey });
  team.start();
  const { designers } = await team.register('A clock workshop', names.map(name => ({ name, style: 'plain and warm', view: `You believe ${name} knows best.` })));
  designers.forEach(({ id, name }, i) => {
    const pickOne = (list: readonly string[]) => list[i % list.length]!;
    team.submit(id, { type: 'look', look: { palette: pickOne(LOOKS.palette), type: pickOne(LOOKS.type), shape: pickOne(LOOKS.shape), art: pickOne(LOOKS.art) } });
    // Bo makes no prices, so not every row is full.
    for (const kind of KINDS) if (name !== 'Bo' || kind !== 'prices') team.submit(id, blockBy(name, kind, i));
    team.setProgress(id, 'done');
  });
  const expected = names.length * (KINDS.length + 1) - (names.includes('Bo') ? 1 : 0);
  await team.until(({ changes, team: now }) => changes.length === expected && Object.values(now!.progress).every(progress => progress === 'done'));
  team.stop();
  return `/d/${pageId}`;
}
