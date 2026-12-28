import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import type { AppMix } from '../../src/shared/blueprint/app-mix';
import type { Blueprint } from '../../src/shared/blueprint/blueprint';
import { choiceOf, creditsOf } from '../../src/client/apps/finish-dialog';
import { zip } from '../../src/client/made/zip';

test('another program can open our zip, with every file exactly as it was', () => {
  const folder = mkdtempSync(join(tmpdir(), 'sevenquill-zip-')), bytes = Uint8Array.from({ length: 3000 }, (_, i) => (i * 7) % 256);
  const files = [{ path: 'app/DESIGN.md', content: '# Café “Ünder” 日本\n' }, { path: 'app/parts/ü.html', content: '' }, { path: 'app/raw.bin', content: bytes }];
  writeFileSync(join(folder, 'kit.zip'), zip(files));
  expect(execFileSync('unzip', ['-t', join(folder, 'kit.zip')], { encoding: 'utf8' })).toContain('No errors');
  // Python reads names as UTF-8 only when the archive says they are.
  execFileSync('python3', ['-I', '-c', 'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', join(folder, 'kit.zip'), folder]);
  for (const { path, content } of files) expect(new Uint8Array(readFileSync(join(folder, path)))).toEqual(typeof content === 'string' ? new TextEncoder().encode(content) : content);
});

const blueprint = { parts: [{ id: 'top', title: 'Today' }, { id: 'todo', title: 'To do' }] } as unknown as Blueprint;
const mixOf = (top: string | null, todo: string | null, colors: string | null = 'ada'): AppMix => ({
  picked: Object.fromEntries(Object.entries({ top, todo }).flatMap(([id, designer]) => (designer ? [[id, { designer, version: `${designer} ${id}`, newer: null }]] : []))),
  wornFrom: { colors, type: 'ada', shell: 'ada' }, wornVersions: { colors: colors && `${colors} look`, type: 'ada look', shell: 'ada shell' },
}) as unknown as AppMix;

test('an app can be finished only when every part and the whole look are chosen', () => {
  expect(choiceOf(mixOf('ada', 'bo'), blueprint)).toEqual({ colors: 'ada look', type: 'ada look', shell: 'ada shell', parts: { top: 'ada top', todo: 'bo todo' } });
  expect(choiceOf(mixOf('ada', null), blueprint)).toBeNull();
  expect(choiceOf(mixOf('ada', 'bo', null), blueprint)).toBeNull();
});

test('credits read like a sentence, starting with whoever made the most', () => {
  const nameOf = (id: string) => id[0]!.toUpperCase() + id.slice(1);
  expect(creditsOf(mixOf('ada', 'ada'), blueprint, nameOf)).toBe('All of it by Ada.');
  expect(creditsOf(mixOf('ada', 'bo', 'cleo'), blueprint, nameOf)).toBe('Mostly Ada, with To do by Bo and colors by Cleo.');
});
