import { describe, expect, it } from 'vitest';
import { catalogModSchema, keysNotNeededFor } from '../catalog';
import { withUnreadRows } from './index';

const metaWith = (sourceVersions: readonly Record<string, unknown>[]) => catalogModSchema.parse({
  modId: 'demo', name: 'Demo', summary: '示範', authors: ['x'], links: { modrinth: 'https://modrinth.com/mod/demo' },
  mcVersions: ['1.20.4'], loaders: ['forge'], format: 'json',
  translation: { status: 'machine', license: 'CC-BY-SA-4.0', source: { name: 'x', url: null } },
  updatedAt: '2026-01-01', sourceVersions,
});

describe('withUnreadRows', () => {
  it('adds a row needing every key for a loader whose jar was not read, so its keys stay in the pack', () => {
    const meta = metaWith([{ modVersion: '1.0', mcVersion: '1.20.4', loader: 'forge', missingKeys: ['fabric.only'] }]);
    expect([...keysNotNeededFor(meta, '1.20.4')]).toEqual(['fabric.only']);
    const next = withUnreadRows(meta, [{ mcVersion: '1.20.4', loader: 'fabric' }]);
    expect(next?.sourceVersions.at(-1)).toEqual({ mcVersion: '1.20.4', loader: 'fabric', missingKeys: [] });
    expect(next?.loaders).toEqual(['forge', 'fabric']);
    expect(next && keysNotNeededFor(next, '1.20.4').size).toBe(0);
  });

  it('keeps the update date, because no translation changed', () => {
    const meta = metaWith([{ modVersion: '1.0', mcVersion: '1.20.4', loader: 'forge' }]);
    expect(withUnreadRows(meta, [{ mcVersion: '1.20.4', loader: 'fabric' }])?.updatedAt).toBe('2026-01-01');
  });

  it('ignores Minecraft versions without any row: their packs already hold every key', () => {
    const meta = metaWith([{ modVersion: '1.0', mcVersion: '1.20.4', loader: 'forge' }]);
    expect(withUnreadRows(meta, [{ mcVersion: '1.21.1', loader: 'fabric' }])).toBeNull();
  });

  it('never touches a combination that was read from a real jar', () => {
    const meta = metaWith([{ modVersion: '1.0', mcVersion: '1.20.4', loader: 'forge', missingKeys: ['a'] }]);
    expect(withUnreadRows(meta, [{ mcVersion: '1.20.4', loader: 'forge' }])).toBeNull();
  });

  it('stops assuming an unread row is complete', () => {
    const meta = metaWith([{ mcVersion: '1.20.4', loader: 'forge', missingKeys: ['a'] }]);
    const next = withUnreadRows(meta, [{ mcVersion: '1.20.4', loader: 'forge' }]);
    expect(next?.sourceVersions).toEqual([{ mcVersion: '1.20.4', loader: 'forge', missingKeys: [] }]);
    expect(next && withUnreadRows(next, [{ mcVersion: '1.20.4', loader: 'forge' }])).toBeNull();
  });
});
