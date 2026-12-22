import { describe, expect, it } from 'vitest';
import type { ModSummary } from '../lib/summary';
import { filterMods, isFiltering, NO_FILTER, sortMods, toggleValue } from './filterMods';

const mod = (modId: string, over: Partial<ModSummary> = {}): ModSummary => ({
  modId, name: modId, nameZh: null, aliases: [], summary: '', mcVersions: ['1.20.1'], loaders: ['forge'],
  status: 'partial', percent: 50, total: 2, updatedAt: '2026-10-01', icon: null, hasGuide: false, translated: 1, banner: null, downloads: null, builtinPercent: null, ...over,
});

const NONE = NO_FILTER;
const ids = (list: readonly ModSummary[]) => list.map((m) => m.modId);

describe('filterMods', () => {
  const mods = [
    mod('alpha', { loaders: ['fabric'], status: 'reviewed', summary: 'Adds shiny ores' }),
    mod('beta', { mcVersions: ['1.21.1', '1.20.1'], nameZh: '貝塔', hasGuide: true }),
    mod('gamma', { mcVersions: ['1.12.2'], status: 'machine', loaders: ['quilt'] }),
  ];

  it('returns all mods with no filter', () => {
    expect(ids(filterMods(mods, NONE))).toEqual(['alpha', 'beta', 'gamma']);
  });

  it('filters by any of several loaders and by version', () => {
    expect(ids(filterMods(mods, { ...NONE, loaders: ['forge'] }))).toEqual(['beta']);
    expect(ids(filterMods(mods, { ...NONE, loaders: ['fabric', 'quilt'] }))).toEqual(['alpha', 'gamma']);
    expect(ids(filterMods(mods, { ...NONE, version: '1.20.1' }))).toEqual(['alpha', 'beta']);
  });

  it('finds mods by the Chinese names players use', () => {
    const list = [mod('create', { aliases: ['機械動力'] }), mod('jei', { aliases: ['JEI', '物品管理器'] })];
    expect(ids(filterMods(list, { ...NONE, query: '機械' }))).toEqual(['create']);
    expect(ids(filterMods(list, { ...NONE, query: '物品管理器' }))).toEqual(['jei']);
  });

  it('filters by any of several statuses, built-in included', () => {
    const list = [mod('m', { status: 'machine' }), mod('b', { status: 'builtin' }), mod('r', { status: 'reviewed' })];
    expect(ids(filterMods(list, { ...NONE, statuses: ['machine'] }))).toEqual(['m']);
    expect(ids(filterMods(list, { ...NONE, statuses: ['builtin', 'reviewed'] }))).toEqual(['b', 'r']);
  });

  it('matches built-in mods only on Minecraft version and loader pairs that have a jar', () => {
    const rrls = mod('rrls', {
      status: 'builtin', mcVersions: ['26.3', '1.20.1'], loaders: ['forge', 'neoforge'],
      versions: [{ mcVersion: '26.3', loaders: ['neoforge'] }, { mcVersion: '1.20.1', loaders: ['forge'] }],
    });
    expect(filterMods([rrls], { ...NONE, loaders: ['forge'], version: '26.3' })).toEqual([]);
    expect(ids(filterMods([rrls], { ...NONE, loaders: ['neoforge'], version: '26.3' }))).toEqual(['rrls']);
    expect(ids(filterMods([rrls], { ...NONE, loaders: ['forge', 'neoforge'], version: '26.3' }))).toEqual(['rrls']);
    expect(ids(filterMods([rrls], { ...NONE, loaders: ['forge'] }))).toEqual(['rrls']);
    expect(ids(filterMods([rrls], { ...NONE, version: '1.20.1' }))).toEqual(['rrls']);
  });

  it('searches name, Chinese name, summary and id, ignoring case and spaces around', () => {
    expect(ids(filterMods(mods, { ...NONE, query: '  ALPHA ' }))).toEqual(['alpha']);
    expect(ids(filterMods(mods, { ...NONE, query: '貝塔' }))).toEqual(['beta']);
    expect(ids(filterMods(mods, { ...NONE, query: 'shiny' }))).toEqual(['alpha']);
    expect(filterMods(mods, { ...NONE, query: 'nothing' })).toEqual([]);
  });

  it('keeps only mods with a guide when asked', () => {
    expect(ids(filterMods(mods, { ...NONE, guideOnly: true }))).toEqual(['beta']);
  });

  it('combines conditions', () => {
    expect(ids(filterMods(mods, { ...NONE, loaders: ['forge', 'fabric'], statuses: ['reviewed'] }))).toEqual(['alpha']);
  });
});

describe('isFiltering', () => {
  it('is false only for the empty filter', () => {
    expect(isFiltering(NONE)).toBe(false);
    expect(isFiltering({ ...NONE, query: '  ' })).toBe(false);
    expect(isFiltering({ ...NONE, query: 'a' })).toBe(true);
    expect(isFiltering({ ...NONE, loaders: ['forge'] })).toBe(true);
    expect(isFiltering({ ...NONE, version: '1.20.1' })).toBe(true);
    expect(isFiltering({ ...NONE, statuses: ['machine'] })).toBe(true);
    expect(isFiltering({ ...NONE, guideOnly: true })).toBe(true);
  });
});

describe('toggleValue', () => {
  it('adds or removes a value without mutating the input', () => {
    const before = ['a'];
    expect(toggleValue(before, 'b')).toEqual(['a', 'b']);
    expect(toggleValue(before, 'a')).toEqual([]);
    expect(before).toEqual(['a']);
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
