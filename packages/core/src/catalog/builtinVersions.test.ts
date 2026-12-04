import { describe, expect, it } from 'vitest';
import {
  builtinCombos, builtinLoaders, builtinMcVersions, builtinSupports, builtinVersionIssues, mergeBuiltinVersions, type BuiltinVersion,
} from './builtinVersions';

const versions: readonly BuiltinVersion[] = [
  { mcVersion: '26.3', loaders: ['neoforge', 'fabric'] },
  { mcVersion: '1.21.1', loaders: ['forge', 'neoforge'] },
];

describe('builtin version helpers', () => {
  it('derives the flat Minecraft version list, newest first', () => {
    expect(builtinMcVersions(versions)).toEqual(['26.3', '1.21.1']);
  });

  it('derives the flat loader list in LOADERS order', () => {
    expect(builtinLoaders(versions)).toEqual(['forge', 'neoforge', 'fabric']);
  });

  it('lists every Minecraft version and loader pair', () => {
    expect(builtinCombos(versions)).toEqual([
      { mcVersion: '26.3', loader: 'neoforge' },
      { mcVersion: '26.3', loader: 'fabric' },
      { mcVersion: '1.21.1', loader: 'forge' },
      { mcVersion: '1.21.1', loader: 'neoforge' },
    ]);
  });

  it('answers whether a pair is supported without assuming every loader at every version', () => {
    expect(builtinSupports(versions, '26.3', 'fabric')).toBe(true);
    expect(builtinSupports(versions, '26.3', 'forge')).toBe(false);
    expect(builtinSupports(versions, '1.20.1', 'forge')).toBe(false);
  });
});

describe('mergeBuiltinVersions', () => {
  it('adds new versions and loaders, keeping newest-first and LOADERS order', () => {
    const merged = mergeBuiltinVersions(versions, [
      { mcVersion: '1.21.1', loaders: ['fabric', 'forge'] },
      { mcVersion: '26.1', loaders: ['quilt', 'fabric'] },
    ]);
    expect(merged).toEqual([
      { mcVersion: '26.3', loaders: ['neoforge', 'fabric'] },
      { mcVersion: '26.1', loaders: ['fabric', 'quilt'] },
      { mcVersion: '1.21.1', loaders: ['forge', 'neoforge', 'fabric'] },
    ]);
  });

  it('does not modify its input and drops versions without loaders', () => {
    const before = JSON.stringify(versions);
    expect(mergeBuiltinVersions(versions, [{ mcVersion: '26.2', loaders: [] }])).toEqual(versions);
    expect(JSON.stringify(versions)).toBe(before);
  });
});

describe('builtinVersionIssues', () => {
  it('accepts ordered, unique versions and loaders', () => {
    expect(builtinVersionIssues(versions)).toEqual([]);
  });

  it('reports versions that are out of order or repeated', () => {
    expect(builtinVersionIssues([...versions].reverse())).toContain('versions 須依 Minecraft 版本由新到舊排列');
    expect(builtinVersionIssues([versions[0]!, versions[0]!])).toContain('versions 的 Minecraft 版本 26.3 重複');
  });

  it('reports loaders that are out of order or repeated', () => {
    expect(builtinVersionIssues([{ mcVersion: '26.3', loaders: ['fabric', 'neoforge'] }])).toContain('26.3 的 loaders 須依 forge、neoforge、fabric、quilt 的順序排列且不可重複');
    expect(builtinVersionIssues([{ mcVersion: '26.3', loaders: ['fabric', 'fabric'] }])).toContain('26.3 的 loaders 須依 forge、neoforge、fabric、quilt 的順序排列且不可重複');
  });
});
