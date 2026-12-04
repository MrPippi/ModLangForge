import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import type { DetectedMod, ModProject } from '../types';
import { buildProject, mergeProject, updateEntry } from '../merge';
import { buildLangPairs, exportProjects, langFileName, PACK_FORMATS, type ExportOptions } from './index';

function project(modId: string, format: ModProject['format'] = 'json'): ModProject {
  const d: DetectedMod = {
    modId, name: modId, version: '1', jarName: `${modId}.jar`, format,
    source: { a: 'Apple', b: 'Banana' }, order: ['a', 'b'],
  };
  return updateEntry(buildProject(d, 1), 'a', '蘋果', 2);
}

const opts = (o: Partial<ExportOptions> = {}): ExportOptions => ({
  kind: 'merged-pack', untranslated: 'keep-source', mcVersion: '1.20.1', description: '測試', ...o,
});

async function unzip(blob: Blob): Promise<JSZip> {
  return JSZip.loadAsync(await blob.arrayBuffer());
}

async function text(zip: JSZip, path: string): Promise<string | undefined> {
  return zip.file(path)?.async('string');
}

describe('helpers', () => {
  it('langFileName by format', () => {
    expect(langFileName('json')).toBe('zh_tw.json');
    expect(langFileName('lang')).toBe('zh_tw.lang');
  });

  it('buildLangPairs keep-source fills source, skip drops untranslated', () => {
    const p = project('demo');
    expect(buildLangPairs(p, 'keep-source')).toEqual([['a', '蘋果'], ['b', 'Banana']]);
    expect(buildLangPairs(p, 'skip')).toEqual([['a', '蘋果']]);
  });

  it('buildLangPairs excludes obsolete entries', () => {
    const p = mergeProject(project('demo'), {
      modId: 'demo', name: 'demo', version: '2', jarName: 'demo.jar', format: 'json', source: { b: 'Banana' }, order: ['b'],
    }, 3);
    expect(buildLangPairs(p, 'keep-source')).toEqual([['b', 'Banana']]);
  });

  it('PACK_FORMATS contains 1.20.1 → 15', () => {
    expect(PACK_FORMATS.find((f) => f.mcVersion === '1.20.1')?.packFormat).toBe(15);
  });
});

describe('exportProjects', () => {
  it('rejects empty selection', async () => {
    await expect(exportProjects([], opts())).rejects.toThrow();
  });

  it('merged-pack contains pack.mcmeta and every mod lang file', async () => {
    const res = await exportProjects([project('a'), project('b', 'lang')], opts({ mcVersion: '1.21.1' }));
    expect(res.fileName).toBe('ModLangForge-zh_tw.zip');
    const zip = await unzip(res.blob);
    const meta = JSON.parse((await text(zip, 'pack.mcmeta')) ?? '{}');
    expect(meta).toEqual({ pack: { pack_format: 34, description: '測試' } });
    expect(JSON.parse((await text(zip, 'assets/a/lang/zh_tw.json')) ?? '{}')).toEqual({ a: '蘋果', b: 'Banana' });
    expect(await text(zip, 'assets/b/lang/zh_tw.lang')).toBe('a=蘋果\nb=Banana\n');
  });

  it('writes only pack_format and description for formats below 65', async () => {
    const res = await exportProjects([project('a')], opts({ mcVersion: '1.21.8' }));
    const meta = JSON.parse((await text(await unzip(res.blob), 'pack.mcmeta')) ?? '{}');
    expect(meta).toEqual({ pack: { pack_format: 64, description: '測試' } });
  });

  it('separate-packs nests one zip per mod', async () => {
    const res = await exportProjects([project('a'), project('b')], opts({ kind: 'separate-packs' }));
    expect(res.fileName).toBe('ModLangForge-packs.zip');
    const outer = await unzip(res.blob);
    const inner = await JSZip.loadAsync((await outer.file('b-zh_tw.zip')?.async('uint8array')) ?? new Uint8Array());
    expect(await text(inner, 'pack.mcmeta')).toContain('"pack_format": 15');
    expect(await text(inner, 'assets/b/lang/zh_tw.json')).toBeDefined();
  });

  it('separate-packs never overwrites a zip when a duplicate id collides with another namespace name', async () => {
    const res = await exportProjects([project('a'), project('a'), project('a-2'), project('a')], opts({ kind: 'separate-packs' }));
    const names = Object.keys((await unzip(res.blob)).files).sort();
    expect(names).toEqual(['a-2-2-zh_tw.zip', 'a-2-zh_tw.zip', 'a-3-zh_tw.zip', 'a-zh_tw.zip']);
  });

  it('lang-files with one mod downloads the file directly', async () => {
    const res = await exportProjects([project('a')], opts({ kind: 'lang-files', untranslated: 'skip' }));
    expect(res.fileName).toBe('zh_tw.json');
    expect(await res.blob.text()).toBe('{\n  "a": "蘋果"\n}\n');
  });

  it('lang-files with several mods zips them by modId', async () => {
    const res = await exportProjects([project('a'), project('b', 'lang')], opts({ kind: 'lang-files' }));
    expect(res.fileName).toBe('ModLangForge-lang.zip');
    const zip = await unzip(res.blob);
    expect(await text(zip, 'a/zh_tw.json')).toBeDefined();
    expect(await text(zip, 'b/zh_tw.lang')).toBeDefined();
  });

  it('rejects Minecraft versions that are not in the table', async () => {
    await expect(exportProjects([project('a')], opts({ mcVersion: '9.9' }))).rejects.toThrow('不支援的 Minecraft 版本：9.9');
    await expect(exportProjects([project('a')], opts({ kind: 'separate-packs', mcVersion: '9.9' }))).rejects.toThrow('不支援的 Minecraft 版本：9.9');
  });

  it.each([
    ['1.20.1', { pack_format: 15, description: '測試' }],
    ['1.21.8', { pack_format: 64, description: '測試' }],
    ['1.21.10', { description: '測試', min_format: [69, 0], max_format: [69, 0] }],
    ['26.3', { description: '測試', min_format: [97, 1], max_format: [97, 1] }],
  ])('writes the pack.mcmeta for %s', async (mcVersion, pack) => {
    const res = await exportProjects([project('a')], opts({ mcVersion }));
    expect(JSON.parse((await text(await unzip(res.blob), 'pack.mcmeta')) ?? '{}')).toEqual({ pack });
  });

  it('writes the new pack.mcmeta into every separate pack', async () => {
    const res = await exportProjects([project('a'), project('b')], opts({ kind: 'separate-packs', mcVersion: '26.2' }));
    const outer = await unzip(res.blob);
    for (const name of ['a-zh_tw.zip', 'b-zh_tw.zip']) {
      const inner = await JSZip.loadAsync((await outer.file(name)?.async('uint8array')) ?? new Uint8Array());
      expect(JSON.parse((await text(inner, 'pack.mcmeta')) ?? '{}')).toEqual({ pack: { description: '測試', min_format: [88, 0], max_format: [88, 0] } });
    }
  });
});
