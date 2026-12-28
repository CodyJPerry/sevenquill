import { AppConnection } from '../../src/client/apps/app-connection';
import type { Blueprint } from '../../src/shared/blueprint/blueprint';
import type { Look } from '../../src/shared/blueprint/design';
import { BLUEPRINT, LOOK, PROGRAM, SHELL, TOP, todo } from '../pretend/app.mjs';

const COLORS = [{}, { paper: '#10202c', panel: '#1c3140', ink: '#f4f0e6', muted: '#c3ccd0', line: '#6f8896' }, { paper: '#f6e27a', panel: '#fff3b8', ink: '#2a1a05', muted: '#54421f', line: '#8a7130' }];

/** Fills an app page the way the helper does, without running any AI. The team stays connected, so a test can keep designing. */
export async function makeApp(site: string, names: readonly string[]) {
  const { pageId, teamKey } = (await (await fetch(`${site}/api/apps`, { method: 'POST' })).json()) as { pageId: string; teamKey: string };
  const team = new AppConnection({ socketAddress: `${site.replace(/^http/, 'ws')}/api/apps/${pageId}/socket`, teamKey });
  team.start();
  const { designers } = await team.register('A pottery planner', names.map(name => ({ name, style: 'plain and warm', view: `You believe ${name} knows best.` })));
  await team.setPlan({ blueprint: BLUEPRINT as Blueprint, program: PROGRAM });
  designers.forEach(({ id, name }, i) => {
    team.submit(id, { type: 'look', look: { ...LOOK, ...COLORS[i % COLORS.length] } as Look });
    team.submit(id, { type: 'shell', css: SHELL });
    team.submit(id, { type: 'part', part: 'top', html: TOP.replace('<b>', `<b>${name}: `) });
    team.submit(id, { type: 'part', part: 'todo', html: todo(`${name}’s list`) });
    team.setProgress(id, 'done');
  });
  await team.settled();
  return { path: `/a/${pageId}`, team, designers };
}
