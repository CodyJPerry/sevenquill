import { useMemo, useState } from 'react';
import { type AppChange, type AppMix, buildAppMix, newestVersions, type Worn } from '../../shared/blueprint/app-mix';
import type { Blueprint } from '../../shared/blueprint/blueprint';
import type { Designer } from '../../shared/mix/designers';
import { loadOff, saveOff } from '../designer-switches';
import type { AppConnection, AppPageState } from './app-connection';

export const WORN: readonly (readonly [Worn, string])[] = [['colors', 'Colors'], ['type', 'Type'], ['shell', 'Arrangement']];

/** What anyone can do to the shared app, and what it looks like now. */
export type AppMixing = {
  mix: AppMix;
  blueprint: Blueprint;
  designers: readonly Designer[];
  /** Designers with something in the app, switched on or not. */
  chosen: readonly Designer[];
  nameOf: (designer: string) => string;
  isOff: (designer: string) => boolean;
  /** Whether a designer has made something yet: `part chart`, `look` or `shell`. */
  hasMade: (designer: string, thing: string) => boolean;
  take: (designer: string, part: string) => void;
  takeAll: (designer: string) => void;
  putBack: (part: string) => void;
  wear: (what: Worn, designer: string) => void;
  flip: (designer: string) => void;
  /** What just happened, in words. */
  said: string;
};

export const listed = (names: readonly string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** Says what a switch did to your app, by comparing it before and after. */
export function describeAppSwitch(before: AppMix, after: AppMix, { parts }: Blueprint, nameOf: (designer: string) => string): string {
  const moved = parts.filter(({ id }) => before.picked[id]?.version !== after.picked[id]?.version);
  const gone = moved.filter(({ id }) => !after.picked[id]).map(({ title }) => title);
  const said = moved.flatMap(({ id, title }) => (after.picked[id] ? [`${title} is ${nameOf(after.picked[id].designer)}’s now.`] : []));
  if (gone.length) said.push(`${listed(gone)} left your app.`);
  if (WORN.some(([what]) => before.wornFrom[what] !== after.wornFrom[what]) && after.look) said.push('Its look changed.');
  return said.join(' ') || 'Nothing in your app changed.';
}

/** `null` until there's a team and a plan. */
export function useAppMixing(pageId: string, connection: AppConnection, { team, plan, changes, pending, status, problem }: AppPageState): AppMixing | null {
  const [off, setOff] = useState(() => loadOff(pageId)), [said, setSaid] = useState('');
  const everything = useMemo((): AppChange[] => [...changes, ...pending], [changes, pending]);
  const newest = useMemo(() => newestVersions(changes), [changes]);
  const mix = useMemo(() => buildAppMix(everything, designer => off.has(designer)), [everything, off]);
  const whole = useMemo(() => buildAppMix(everything), [everything]);
  if (!team || !plan) return null;

  const { blueprint } = plan, { designers } = team;
  const nameOf = (id: string) => designers.find(designer => designer.id === id)?.name ?? 'A designer';
  const titleOf = (id: string) => blueprint.parts.find(part => part.id === id)?.title ?? 'That part';
  const switchTo = (next: ReadonlySet<string>) => { setOff(next); saveOff(pageId, next); };
  const turnOn = (designer: string) => { if (off.has(designer)) switchTo(new Set([...off].filter(id => id !== designer))); };
  /** Offline picks wait and are sent later. A full page never takes them, so it says so now. */
  const canChange = () => {
    if (status !== 'busy') return true;
    setSaid('This page is full right now, so you can look but not pick.');
    return false;
  };
  const inUse = new Set([whole, mix].flatMap(({ picked, wornFrom }) => [...Object.values(picked).map(({ designer }) => designer), ...Object.values(wornFrom)]));

  return {
    mix, blueprint, designers, nameOf,
    said: problem ?? said,
    chosen: designers.filter(({ id }) => inUse.has(id) || off.has(id)),
    isOff: designer => off.has(designer),
    hasMade: (designer, thing) => newest[designer]?.[thing] !== undefined,
    take(designer, part) {
      const version = newest[designer]?.[`part ${part}`];
      if (!version || !canChange()) return;
      const before = mix.picked[part]?.designer;
      turnOn(designer);
      connection.mix({ type: 'pick', versions: [version] });
      setSaid(before && before !== designer ? `${titleOf(part)} is ${nameOf(designer)}’s now, instead of ${nameOf(before)}’s.` : `${nameOf(designer)}’s ${titleOf(part)} is in your app.`);
    },
    takeAll(designer) {
      const versions = Object.values(newest[designer] ?? {});
      if (!versions.length || !canChange()) return;
      turnOn(designer);
      connection.mix({ type: 'pick', versions });
      setSaid(`Your app is all ${nameOf(designer)}’s now. Swap any part you like.`);
    },
    putBack(part) {
      const before = mix.picked[part];
      if (!before || !canChange()) return;
      connection.mix({ type: 'remove', part });
      setSaid(`${nameOf(before.designer)}’s ${titleOf(part)} went back.`);
    },
    wear(what, designer) {
      const version = newest[designer]?.[what === 'shell' ? 'shell' : 'look'];
      if (!version || !canChange()) return;
      turnOn(designer);
      connection.mix({ type: 'wear', what, version });
      setSaid(`Your app has ${nameOf(designer)}’s ${what === 'shell' ? 'arrangement' : what}.`);
    },
    flip(designer) {
      const next = new Set(off);
      if (!next.delete(designer)) next.add(designer);
      switchTo(next);
      setSaid(describeAppSwitch(mix, buildAppMix(everything, id => next.has(id)), blueprint, nameOf));
    },
  };
}
