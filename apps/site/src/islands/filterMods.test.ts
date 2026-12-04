import { describe, expect, it } from 'vitest';
import type { ModSummary } from '../lib/summary';
import { ALL, filterMods, sortMods } from './filterMods';

const mod = (modId: string, over: Partial<ModSummary> = {}): ModSummary => ({
  modId, name: modId, nameZh: null, summary: '', mcVersions: ['1.20.1'], loaders: ['forge'],
  status: 'partial', percent: 50, total: 2, updatedAt: '2026-10-01', icon: null, hasGuide: false, translated: 1, banner: null, downloads: null, builtinPercent: null, ...over,
});

const NONE = { loader: ALL, version: ALL, status: ALL };

describe('filterMods', () => {
  const mods = [
    mod('alpha', { loaders: ['fabric'], status: 'reviewed' }),
    mod('beta', { mcVersions: ['1.21.1', '1.20.1'] }),
    mod('gamma', { mcVersions: ['1.12.2'], status: 'machine' }),
  ];

  it('returns all mods with no filter', () => {
    expect(filterMods(mods, NONE).map((m) => m.modId)).toEqual(['alpha', 'beta', 'gamma']);
  });

  it('filters by loader and version', () => {
    expect(filterMods(mods, { ...NONE, loader: 'forge' }).map((m) => m.modId)).toEqual(['beta', 'gamma']);
    expect(filterMods(mods, { ...NONE, loader: 'forge', version: '1.20.1' }).map((m) => m.modId)).toEqual(['beta']);
  });

  it('filters built-in mods by status', () => {
    const list = [mod('m', { status: 'machine' }), mod('b', { status: 'builtin' })];
    expect(filterMods(list, { ...NONE, status: 'machine' }).map((x) => x.modId)).toEqual(['m']);
    expect(filterMods(list, { ...NONE, status: 'builtin' }).map((x) => x.modId)).toEqual(['b']);
  });

  it('matches built-in mods only on Minecraft version and loader pairs that have a jar', () => {
    const rrls = mod('rrls', {
      status: 'builtin', mcVersions: ['26.3', '1.20.1'], loaders: ['forge', 'neoforge'],
      versions: [{ mcVersion: '26.3', loaders: ['neoforge'] }, { mcVersion: '1.20.1', loaders: ['forge'] }],
    });
    expect(filterMods([rrls], { ...NONE, loader: 'forge', version: '26.3' })).toEqual([]);
    expect(filterMods([rrls], { ...NONE, loader: 'neoforge', version: '26.3' }).map((m) => m.modId)).toEqual(['rrls']);
    expect(filterMods([rrls], { ...NONE, loader: 'forge' }).map((m) => m.modId)).toEqual(['rrls']);
    expect(filterMods([rrls], { ...NONE, version: '1.20.1' }).map((m) => m.modId)).toEqual(['rrls']);
  });

  it('filters by status', () => {
    expect(filterMods(mods, { ...NONE, status: 'machine' }).map((m) => m.modId)).toEqual(['gamma']);
  });
});

describe('sortMods', () => {
  const mods = [
    mod('beta', { percent: 80, updatedAt: '2026-10-03' }),
    mod('alpha', { percent: 80, updatedAt: '2026-10-01' }),
    mod('gamma', { percent: 100, updatedAt: '2026-10-02' }),
  ];

  it('sorts by name', () => {
    expect(sortMods(mods, 'name').map((m) => m.modId)).toEqual(['alpha', 'beta', 'gamma']);
  });

  it('sorts by most recently updated', () => {
    expect(sortMods(mods, 'updated').map((m) => m.modId)).toEqual(['beta', 'gamma', 'alpha']);
  });

  it('sorts by percent descending, ties by name', () => {
    expect(sortMods(mods, 'percent').map((m) => m.modId)).toEqual(['gamma', 'alpha', 'beta']);
  });

  it('sorts by downloads, mods without downloads last by name', () => {
    const m = (id: string, count: number | null) => mod(id, { downloads: count === null ? null : { count, platform: id === 'c' ? 'curseforge' : 'modrinth' } });
    const sorted = sortMods([m('b', null), m('a', null), m('c', 10), m('d', 500)], 'downloads');
    expect(sorted.map((x) => x.modId)).toEqual(['d', 'c', 'a', 'b']);
  });

  it('does not mutate the input', () => {
    const before = mods.map((m) => m.modId);
    sortMods(mods, 'name');
    expect(mods.map((m) => m.modId)).toEqual(before);
  });
});
