import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { catalogModpackSchema } from '../modpack/schema';
import { readExistingModpack, writeModpackFiles } from './modpackStore';

const META = catalogModpackSchema.parse({
  id: 'pack', name: 'Pack', summary: '簡介', authors: ['a'],
  links: { modrinth: 'https://modrinth.com/modpack/pack' },
  source: { platform: 'modrinth', projectId: 'AbCd1234', version: '1.0.0', mcVersion: '1.21.1', loader: 'neoforge' },
  mods: [], translation: { status: 'machine', license: 'CC-BY-SA-4.0', source: { name: 't', url: null } },
  ftbquests: { status: 'supported', layout: 'single' }, updatedAt: '2026-10-17',
});

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'mlf-store-'));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('modpack store', () => {
  it('returns null for a missing modpack', async () => {
    expect(await readExistingModpack(root, 'none')).toBeNull();
  });

  it('writes meta, KubeJS English and quest English and reads them back', async () => {
    await writeModpackFiles(root, 'pack', { meta: META, kubejsEn: { kubejs: { a: 'A' } }, questsEn: { q: 'Q' } });
    expect(await readExistingModpack(root, 'pack')).toEqual({ meta: META, kubejsEn: { kubejs: { a: 'A' } }, questsEn: { q: 'Q' } });
    expect((await readFile(join(root, 'pack', 'modpack.json'), 'utf8')).endsWith('}\n')).toBe(true);
  });

  it('writes only the namespaces and quest file it is given and leaves zh_tw untouched', async () => {
    await writeModpackFiles(root, 'pack', { meta: META, kubejsEn: { kubejs: { a: 'A' } } });
    await writeFile(join(root, 'pack', 'kubejs', 'kubejs', 'zh_tw.json'), '{"a":"甲"}', 'utf8');
    await writeModpackFiles(root, 'pack', { meta: META, kubejsEn: { kubejs: { a: 'A', b: 'B' } } });
    expect(await readFile(join(root, 'pack', 'kubejs', 'kubejs', 'zh_tw.json'), 'utf8')).toBe('{"a":"甲"}');
    expect(await readdir(join(root, 'pack'))).toEqual(['kubejs', 'modpack.json']);
    expect((await readExistingModpack(root, 'pack'))?.questsEn).toBeUndefined();
  });

  it('accepts a BOM and rejects broken JSON with the file path', async () => {
    await writeModpackFiles(root, 'pack', { meta: META, kubejsEn: {} });
    await writeFile(join(root, 'pack', 'modpack.json'), '﻿' + JSON.stringify(META), 'utf8');
    expect((await readExistingModpack(root, 'pack'))?.meta.id).toBe('pack');
    await writeFile(join(root, 'pack', 'modpack.json'), '{oops', 'utf8');
    await expect(readExistingModpack(root, 'pack')).rejects.toThrow('modpack.json JSON 解析失敗');
  });
});
