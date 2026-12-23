import { describe, expect, it, vi } from 'vitest';
import { makeJar, makeJarFile } from '@mlf/core/test/makeJar';
import type { ModSummary } from '../lib/summary';
import { droppedFiles } from './droppedFiles';
import { guessGameVersion, type ImportResult, matchMods, mergeResults, pickJars, scanJars, type ScannedJar } from './scanMods';

const summary = (modId: string, over: Partial<ModSummary> = {}): ModSummary => ({
  modId, name: modId, nameZh: null, aliases: [], summary: '', mcVersions: ['1.20.1'], loaders: ['forge'],
  status: 'machine', percent: 50, total: 2, translated: 1, updatedAt: '2026-10-01', icon: null, banner: null, downloads: null, hasGuide: false, builtinPercent: null, ...over,
});
const jar = (modIds: string[], namespaces: string[] = modIds, name: string | null = modIds[0] ?? null): ScannedJar => ({
  fileName: `${modIds[0] ?? 'unknown'}.jar`, identity: { modIds, namespaces, name },
});
const at = (path: string) => ({ path, file: new File([], path.split('/').at(-1)!) });
const paths = (list: readonly { path: string }[]) => list.map((f) => f.path);

describe('pickJars', () => {
  it('keeps only jars, and only the mods folder when a whole game folder is picked', () => {
    expect(paths(pickJars([at('mods/a.jar'), at('mods/b.jar.disabled'), at('mods/readme.txt'), at('mods/1.12.2/c.JAR')]))).toEqual(['mods/a.jar', 'mods/1.12.2/c.JAR']);
    expect(paths(pickJars([at('.minecraft/libraries/x.jar'), at('.minecraft/mods/a.jar')]))).toEqual(['.minecraft/mods/a.jar']);
    expect(paths(pickJars([at('a.jar'), at('stuff/b.jar')]))).toEqual(['a.jar', 'stuff/b.jar']);
  });
});

describe('guessGameVersion', () => {
  it('uses the version most file names agree on', () => {
    expect(guessGameVersion(['jei-1.20.1-forge-15.2.0.27.jar', 'create-1.20.1-0.5.1.f.jar', 'mc1.20.1_x.jar', 'old-1.19.2.jar', 'nover.jar'])).toBe('1.20.1');
  });

  it('gives up without a clear majority', () => {
    expect(guessGameVersion(['a-1.20.1.jar', 'b-1.21.1.jar'])).toBeNull();
    expect(guessGameVersion(['a.jar', 'b-15.2.0.27.jar'])).toBeNull();
    expect(guessGameVersion([])).toBeNull();
  });

  it('does not mistake part of a longer number for a version', () => {
    expect(guessGameVersion(['a-11.20.1.jar', 'b-1.20.1.5.jar'])).toBeNull();
  });
});

describe('matchMods', () => {
  const catalog = [summary('create'), summary('cloth-config2'), summary('litematica', { status: 'builtin' })];

  it('sorts jars into translated, built-in, missing, no text and unreadable', () => {
    const result = matchMods([
      jar(['create']), jar(['litematica']), jar(['newmod'], ['newmod'], 'New Mod'), jar(['lib'], []), { fileName: 'bad.jar', identity: null },
    ], catalog);
    expect(result.translated.map((m) => m.modId)).toEqual(['create']);
    expect(result.builtin.map((m) => m.modId)).toEqual(['litematica']);
    expect(result).toMatchObject({ missing: [{ name: 'New Mod', url: null }], noText: 1, unreadable: ['bad.jar'] });
  });

  it('falls back to the language namespace, but trusts a declared id first', () => {
    expect(matchMods([jar(['cloth_config'], ['cloth-config2'])], catalog).translated.map((m) => m.modId)).toEqual(['cloth-config2']);
    expect(matchMods([jar(['litematica'], ['litematica', 'create'])], catalog).translated).toEqual([]);
  });

  it('lists a mod once and names jars without mod information by file', () => {
    const result = matchMods([jar(['create']), jar(['create']), jar([], ['x'])], catalog);
    expect(result.translated).toHaveLength(1);
    expect(result.missing).toEqual([{ name: 'unknown.jar', url: null }]);
  });
});

describe('mergeResults', () => {
  it('lists each mod once, keeps the entry with a link and adds the counts', () => {
    const empty: ImportResult = { translated: [], builtin: [], missing: [], unnamed: 0, noText: 0, unreadable: [] };
    const merged = mergeResults(
      { ...empty, translated: [summary('jei')], missing: [{ name: 'New Mod', url: 'https://modrinth.com/mod/x' }] },
      { ...empty, translated: [summary('create'), summary('jei')], missing: [{ name: 'new mod', url: null }], noText: 2, unreadable: ['bad.jar'] },
    );
    expect(merged.translated.map((m) => m.modId)).toEqual(['create', 'jei']);
    expect(merged).toMatchObject({ missing: [{ name: 'New Mod', url: 'https://modrinth.com/mod/x' }], noText: 2, unreadable: ['bad.jar'] });
  });
});

describe('scanJars', () => {
  it('reads every jar in order, reports progress and survives broken files', async () => {
    const good = makeJarFile('a.jar', await makeJar({ 'fabric.mod.json': '{"id":"create","name":"Create"}' }));
    const files = [{ path: 'mods/a.jar', file: good }, { path: 'mods/b.jar', file: new File(['x'], 'b.jar') }];
    const onProgress = vi.fn();
    const result = await scanJars(files, onProgress);
    expect(result.map((r) => [r.fileName, r.identity?.modIds ?? null])).toEqual([['a.jar', ['create']], ['b.jar', null]]);
    expect(onProgress.mock.calls.map(([n]) => n)).toEqual([1, 2]);
  });
});

describe('droppedFiles', () => {
  const file = (fullPath: string) => ({ isFile: true, isDirectory: false, name: fullPath.split('/').at(-1), fullPath, file: (ok: (f: File) => void) => ok(new File([], 'x')) });
  const dir = (fullPath: string, children: unknown[]) => {
    const batches = [children.slice(0, 1), children.slice(1), []].filter((b, i, all) => b.length > 0 || i === all.length - 1);
    return { isFile: false, isDirectory: true, name: fullPath.split('/').at(-1), fullPath, createReader: () => ({ readEntries: (ok: (e: unknown[]) => void) => ok(batches.shift() ?? []) }) };
  };
  const drop = (...entries: unknown[]) => ({ items: entries.map((e) => ({ webkitGetAsEntry: () => e })), files: [] }) as unknown as DataTransfer;

  it('walks a dropped folder in batches', async () => {
    expect(paths(await droppedFiles(drop(dir('/mods', [file('/mods/a.jar'), file('/mods/b.jar'), file('/mods/c.txt')]))))).toEqual(['mods/a.jar', 'mods/b.jar']);
  });

  it('only opens the mods folder of a game folder', async () => {
    const saves = dir('/mc/saves', []);
    const open = vi.spyOn(saves, 'createReader');
    expect(paths(await droppedFiles(drop(dir('/mc', [saves, dir('/mc/mods', [file('/mc/mods/a.jar')])]))))).toEqual(['mc/mods/a.jar']);
    expect(open).not.toHaveBeenCalled();
  });

  it('accepts packs dropped directly but not archives inside a folder', async () => {
    expect(paths(await droppedFiles(drop(file('/pack.mrpack'), file('/pack.zip'), file('/a.txt'), dir('/mods', [file('/mods/b.zip'), file('/mods/c.jar')]))))).toEqual(['pack.mrpack', 'pack.zip', 'mods/c.jar']);
  });

  it('falls back to plain files', async () => {
    expect(paths(await droppedFiles({ files: [new File([], 'a.jar')] } as unknown as DataTransfer))).toEqual(['a.jar']);
  });
});
