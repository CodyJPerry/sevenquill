import { describe, expect, test } from 'vitest';
import { SharedUse } from '../../src/client/apps/shared-use';

const drawer = (inside: string | null = null) => ({ inside, load() { return this.inside; }, save(use: string) { this.inside = use; } });
const frame = () => ({ state: '', typed: {} as Record<string, unknown>, setState(state: string) { this.state = state; }, setTyped(part: string, fields: object) { this.typed[part] = fields; }, reset: () => true });

describe('what someone did in an app', () => {
  test('is there on the next page', () => {
    const kept = drawer(), before = frame(), after = frame();
    const here = new SharedUse(kept);
    here.add(before);
    here.heard(before, '{"left":1627.5}');
    here.heardTyping(before, 'add', { note: 'Lunch' });
    new SharedUse(kept).add(after);
    expect(after.state).toBe('{"left":1627.5}');
    expect(after.typed).toEqual({ add: { note: 'Lunch' } });
  });

  test('starts over on the next page too', () => {
    const kept = drawer(), before = frame(), after = frame();
    const here = new SharedUse(kept);
    here.add(before);
    here.heard(before, 'changed');
    here.heardTyping(before, 'add', { note: 'Lunch' });
    here.startOver();
    // The frame answers with a fresh start.
    here.heard(before, 'fresh');
    new SharedUse(kept).add(after);
    expect([after.state, after.typed]).toEqual(['fresh', {}]);
  });

  test('is ignored if it can’t be read', () => {
    for (const bad of ['', '{', 'null', '7', '{"state":5,"typed":{}}', '{"state":"x"}']) {
      const only = frame();
      new SharedUse(drawer(bad)).add(only);
      expect([only.state, only.typed]).toEqual(['', {}]);
    }
  });
});
