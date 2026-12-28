import { useCallback, useMemo, useState } from 'react';
import { buildMix, type Mix } from '../../shared/mix/build-mix';
import type { BlockKind, LookPart } from '../../shared/mix/changes';
import type { Designer } from '../../shared/mix/designers';
import { BLOCK_NAMES, describeSwitch, usuallyAbove } from '../../shared/mix/picking';
import { type DesignerSheet, designerSheets } from '../../shared/mix/sheet';
import type { DesignConnection, DesignState } from './connection';

/** Everything the wall, the phone view and your page need, however they're drawn. */
export type Mixing = {
  request: string;
  designers: readonly Designer[];
  sheets: Record<string, DesignerSheet>;
  mix: Mix;
  /** Designers with a block or look on your page, switched on or not. */
  chosen: readonly Designer[];
  isOff: (designer: string) => boolean;
  nameOf: (designer: string) => string;
  /** The exact version showing on your page, so a newer one can still be taken. */
  isTaken: (version: string) => boolean;
  take: (designer: string, kind: BlockKind, version: string) => void;
  putBack: (kind: BlockKind) => void;
  wear: (part: LookPart, designer: string) => void;
  flip: (designer: string) => void;
  /** What just happened, in words. */
  said: string;
};

const switchesKey = (pageId: string) => `sevenquill:${pageId}:designers-off`;

function loadOff(pageId: string): ReadonlySet<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(switchesKey(pageId)) ?? '[]');
    return new Set(Array.isArray(saved) ? saved.filter(id => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}
function saveOff(pageId: string, off: ReadonlySet<string>) {
  try {
    localStorage.setItem(switchesKey(pageId), JSON.stringify([...off]));
  } catch {
    // Storage is full or blocked. The switches still work until the page is closed.
  }
}

/** `null` until the designers are here. */
export function useMixing(pageId: string, connection: DesignConnection, { team, changes, pending, status, problem }: DesignState): Mixing | null {
  const [off, setOff] = useState(() => loadOff(pageId));
  const [said, setSaid] = useState('');
  const everything = useMemo(() => [...changes, ...pending], [changes, pending]);
  const sheets = useMemo(() => designerSheets(changes), [changes]);
  const mixWithout = useCallback((without: ReadonlySet<string>) => buildMix(everything, ({ author }) => !without.has(author)), [everything]);
  const mix = useMemo(() => mixWithout(off), [mixWithout, off]);
  const whole = useMemo(() => mixWithout(new Set()), [mixWithout]);
  if (!team) return null;

  const { request, designers } = team;
  const nameOf = (id: string) => designers.find(designer => designer.id === id)?.name ?? 'A designer';
  const switchTo = (next: ReadonlySet<string>) => {
    setOff(next);
    saveOff(pageId, next);
  };
  const turnOn = (designer: string) => { if (off.has(designer)) switchTo(new Set([...off].filter(id => id !== designer))); };
  /** Offline picks wait and are sent later. A full page never takes them, so it says so now. */
  const canChange = () => {
    if (status !== 'busy') return true;
    setSaid('This page is full right now, so you can look but not pick.');
    return false;
  };
  const inUse = new Set([...whole.blocks, ...mix.blocks].map(({ agent }) => agent));
  for (const from of [whole.lookFrom, mix.lookFrom]) for (const designer of [from.colors, from.type]) if (designer) inUse.add(designer);

  return {
    request, designers, sheets, mix, nameOf,
    said: problem ?? said,
    chosen: designers.filter(({ id }) => inUse.has(id) || off.has(id)),
    isOff: designer => off.has(designer),
    isTaken: version => mix.blocks.some(block => block.version === version),
    take(designer, kind, version) {
      if (!canChange()) return;
      const before = mix.blocks.find(block => block.kind === kind);
      const name = `${nameOf(designer)}’s ${BLOCK_NAMES[kind]}`;
      const isPlural = /s$|people/.test(BLOCK_NAMES[kind]);
      turnOn(designer);
      connection.mix({ type: 'pick', version, above: usuallyAbove(kind) });
      if (!before) setSaid(`${name} ${isPlural ? 'are' : 'is'} on your page.`);
      else setSaid(before.agent === designer ? `${nameOf(designer)}’s newer ${BLOCK_NAMES[kind]} ${isPlural ? 'are' : 'is'} on your page.` : `${name} replaced ${nameOf(before.agent)}’s.`);
    },
    putBack(kind) {
      const before = mix.blocks.find(block => block.kind === kind);
      if (!before || !canChange()) return;
      connection.mix({ type: 'remove', kind });
      setSaid(`${nameOf(before.agent)}’s ${BLOCK_NAMES[kind]} went back.`);
    },
    wear(part, designer) {
      const version = whole.sheets[designer]?.look;
      if (!version || !canChange()) return;
      turnOn(designer);
      connection.mix({ type: 'pick-look', part, version });
      setSaid(`Your page has ${nameOf(designer)}’s ${part}.`);
    },
    flip(designer) {
      const next = new Set(off);
      if (!next.delete(designer)) next.add(designer);
      switchTo(next);
      setSaid(describeSwitch(mix, mixWithout(next), nameOf));
    },
  };
}
