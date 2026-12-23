import { describe, expect, it } from 'vitest';
import { makeJar } from '@mlf/core/test/makeJar';
import { PackFileError } from './packFileError';
import { nameFromFile, readPackFile } from './readPackFile';

const pack = async (files: Record<string, string>) => new Blob([(await makeJar(files)) as BlobPart]);
const cdn = (id: string) => [`https://cdn.modrinth.com/data/${id}/versions/v1/x.jar`];
const manifest = (files: unknown[] = [{ projectID: 1, fileID: 2 }]) =>
  JSON.stringify({ manifestType: 'minecraftModpack', minecraft: { version: '1.20.1', modLoaders: [] }, files });

describe('nameFromFile', () => {
  it.each([
    ['mods/sodium-fabric-0.8.2+mc26.4.jar', 'sodium'],
    ['mods/Iron_Chests-1.20.1-forge-14.4.4.jar', 'Iron Chests'],
    ['mods/fabric-api-0.140.0+1.21.8.jar', 'fabric-api'],
    ['mods/[1.20.1] SecurityCraft v1.9.8.jar', 'SecurityCraft'],
    ['mods/create.jar', 'create'],
    ['mods/3dskinlayers-fabric-1.7.4.jar', '3dskinlayers'],
  ])('%s → %s', (path, name) => expect(nameFromFile(path)).toBe(name));
});

describe('readPackFile', () => {
  it('reads a Modrinth pack: mods by project id, game version and bundled jars', async () => {
    const contents = await readPackFile(await pack({
      'modrinth.index.json': JSON.stringify({
        formatVersion: 1, game: 'minecraft', dependencies: { minecraft: '1.21.8', 'fabric-loader': '0.17' },
        files: [
          { path: 'mods/sodium-fabric-0.8.jar', downloads: cdn('AANobbMI') },
          { path: 'mods/other-1.0.jar', downloads: ['https://github.com/a/b/other.jar'] },
          { path: 'resourcepacks/pack.zip', downloads: cdn('ZZZ') },
        ],
      }),
      'overrides/mods/extra.jar': 'jar', 'overrides/config/a.toml': '',
    }));
    expect(contents.mcVersion).toBe('1.21.8');
    expect(contents.mods).toEqual([
      { name: 'sodium', platform: 'modrinth', key: 'AANobbMI' },
      { name: 'other', platform: null, key: null },
    ]);
    expect(contents.jars.map((j) => j.path)).toEqual(['overrides/mods/extra.jar']);
    expect(new TextDecoder().decode(await contents.jars[0]!.file.arrayBuffer())).toBe('jar');
  });

  it('reads a CurseForge pack from its mod list and skips links that are not mods', async () => {
    const contents = await readPackFile(await pack({
      'manifest.json': `\uFEFF${manifest()}`,
      'modlist.html': `<ul>
        <li><a href="https://www.curseforge.com/minecraft/mc-mods/JEI">Just Enough Items (JEI) (by mezz)</a></li>
        <li><a href="https://www.curseforge.com/minecraft/mc-mods/a-b">A &amp; B (by x (y))</a></li>
        <li><a href="https://www.curseforge.com/minecraft/shaders/makeup">MakeUp (by z)</a></li>
        <li><a href="javascript:alert(1)">bad</a></li></ul>`,
    }));
    expect(contents).toEqual({
      mcVersion: '1.20.1', jars: [], curseforgeIds: [],
      mods: [{ name: 'Just Enough Items (JEI)', platform: 'curseforge', key: 'jei' }, { name: 'A & B', platform: 'curseforge', key: 'a-b' }],
    });
  });

  it('falls back to project numbers when a CurseForge pack has no mod list', async () => {
    expect(await readPackFile(await pack({ 'manifest.json': manifest([{ projectID: 238222, fileID: 1 }]) })))
      .toEqual({ mcVersion: '1.20.1', mods: [], curseforgeIds: ['238222'], jars: [] });
  });

  it('reads mods from an exported instance without a list', async () => {
    const contents = await readPackFile(await pack({ 'mmc-pack.json': '{}', '.minecraft/mods/a.jar': '', '.minecraft/libraries/b.jar': '' }));
    expect(contents.jars.map((j) => j.path)).toEqual(['.minecraft/mods/a.jar']);
  });

  it('explains what is wrong with files it cannot use', async () => {
    await expect(readPackFile(new Blob(['not a zip']))).rejects.toBeInstanceOf(PackFileError);
    await expect(readPackFile(await pack({ 'pack.mcmeta': '{}' }))).rejects.toBeInstanceOf(PackFileError);
    await expect(readPackFile(await pack({ 'modrinth.index.json': '{oops' }))).rejects.toBeInstanceOf(PackFileError);
    await expect(readPackFile(await pack({ 'manifest.json': '{"manifest_version":2}' }))).rejects.toBeInstanceOf(PackFileError);
  });
});
