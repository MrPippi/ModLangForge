import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import JSZip from 'jszip';
import { makeJar, makeJarFile } from '@mlf/core/test/makeJar';
import type { ModSummary } from '../lib/summary';
import { useCart } from './cartStore';
import { ImportMods } from './ImportMods';

const summary = (modId: string, name: string, status: ModSummary['status'] = 'machine'): ModSummary => ({
  modId, name, nameZh: null, aliases: [], summary: '', mcVersions: ['1.20.1'], loaders: ['forge'],
  status, percent: 50, total: 2, translated: 1, updatedAt: '2026-10-01', icon: null, banner: null, downloads: null, hasGuide: false, builtinPercent: null,
});
const catalog = [summary('create', 'Create'), summary('jei', 'JEI'), summary('litematica', 'Litematica', 'builtin')];
const loadCatalog = async () => catalog;

const modJar = async (id: string, fileName: string) =>
  makeJarFile(fileName, await makeJar({ 'fabric.mod.json': JSON.stringify({ id, name: `Mod ${id}` }), [`assets/${id}/lang/en_us.json`]: '{}' }));

/** 內容可以是二進位的壓縮檔 */
const makeJarWith = (files: Record<string, Uint8Array>) =>
  Object.entries(files).reduce((zip, [path, bytes]) => zip.file(path, bytes), new JSZip()).generateAsync({ type: 'uint8array' });

beforeEach(() => useCart.setState({ items: ['jei'], hydrated: true }));

describe('ImportMods', () => {
  it('finds translated mods, picks the game version and adds the new ones at once', async () => {
    const onVersion = vi.fn();
    render(<ImportMods onVersion={onVersion} loadCatalog={loadCatalog} />);
    await userEvent.upload(screen.getByLabelText('選擇 mods 資料夾'), [
      await modJar('create', 'create-1.20.1.jar'), await modJar('jei', 'jei-1.20.1.jar'),
      await modJar('litematica', 'litematica-1.20.1.jar'), await modJar('newmod', 'newmod-1.20.1.jar'),
    ]);
    await userEvent.click(await screen.findByRole('button', { name: '把 1 個加入合併資源包' }));
    expect(useCart.getState().items).toEqual(['jei', 'create']);
    expect(screen.getByText('都已加入合併資源包')).toBeInTheDocument();
    expect(onVersion).toHaveBeenCalledWith('1.20.1');
    expect(screen.getByText(/看起來你玩的是 Minecraft 1\.20\.1/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Litematica' })).toHaveAttribute('href', '/mods/litematica/');
    expect(screen.getByRole('link', { name: /Mod newmod/ })).toHaveAttribute('href', expect.stringContaining('/requests/?q='));
  });

  it('explains when nothing usable was picked', async () => {
    render(<ImportMods onVersion={vi.fn()} loadCatalog={loadCatalog} />);
    await userEvent.upload(screen.getByLabelText('選擇 mods 資料夾'), new File(['x'], 'readme.txt'));
    expect(await screen.findByRole('alert')).toHaveTextContent('沒有找到模組檔');
  });

  it('retries with the same files when the catalog cannot be loaded', async () => {
    const load = vi.fn<() => Promise<readonly ModSummary[]>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(catalog);
    render(<ImportMods onVersion={vi.fn()} loadCatalog={load} />);
    await userEvent.upload(screen.getByLabelText('改選 .jar 檔'), await modJar('create', 'create.jar'));
    await userEvent.click(await screen.findByRole('button', { name: '重試' }));
    expect(await screen.findByRole('button', { name: '把 1 個加入合併資源包' })).toBeInTheDocument();
  });

  it('accepts dropped files', async () => {
    render(<ImportMods onVersion={vi.fn()} loadCatalog={loadCatalog} />);
    fireEvent.drop(screen.getByTestId('import-mods'), { dataTransfer: { items: [], files: [await modJar('create', 'create.jar')] } });
    expect(await screen.findByRole('button', { name: '把 1 個加入合併資源包' })).toBeInTheDocument();
  });

  describe('modpack files', () => {
    const loadProjects = async () => ({ modrinth: new Map([['CreateId', 'create'], ['LiteId', 'litematica']]), curseforge: new Map([['jei', 'jei']]), curseforgeIds: new Map([['328085', 'create']]) });
    const mrpack = async (minecraft: string, extra: Record<string, string> = {}) => new File([(await makeJar({
      'modrinth.index.json': JSON.stringify({
        dependencies: { minecraft },
        files: ['CreateId', 'LiteId', 'NewId'].map((id) => ({ path: `mods/${id.toLowerCase()}-1.0.jar`, downloads: [`https://cdn.modrinth.com/data/${id}/versions/1/a.jar`] })),
      }), ...extra,
    })) as BlobPart], 'pack.mrpack');

    it('matches the pack list, uses its version and links missing mods to a prefilled wish', async () => {
      const onVersion = vi.fn();
      render(<ImportMods onVersion={onVersion} loadCatalog={loadCatalog} loadProjects={loadProjects} />);
      await userEvent.upload(screen.getByLabelText('選擇整合包檔'), await mrpack('1.20.1'));
      expect(await screen.findByRole('button', { name: '把 1 個加入合併資源包' })).toBeInTheDocument();
      expect(screen.getByText('這個整合包是 Minecraft 1.20.1，已經先選好這個版本。')).toBeInTheDocument();
      expect(onVersion).toHaveBeenCalledWith('1.20.1');
      expect(screen.getByRole('link', { name: 'Litematica' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /newid/ })).toHaveAttribute('href', '/requests/?url=https%3A%2F%2Fmodrinth.com%2Fmod%2FNewId');
      expect(screen.getByText(/看不出哪些模組本來就沒有文字/)).toBeInTheDocument();
    });

    it('leaves the version alone when the site does not support it', async () => {
      const onVersion = vi.fn();
      render(<ImportMods onVersion={onVersion} loadCatalog={loadCatalog} loadProjects={loadProjects} />);
      await userEvent.upload(screen.getByLabelText('選擇整合包檔'), await mrpack('1.7.10'));
      expect(await screen.findByText(/本站目前還不能製作這個版本/)).toBeInTheDocument();
      expect(onVersion).not.toHaveBeenCalled();
    });

    it('says what is wrong with a file that is not a modpack', async () => {
      render(<ImportMods onVersion={vi.fn()} loadCatalog={loadCatalog} loadProjects={loadProjects} />);
      await userEvent.upload(screen.getByLabelText('選擇整合包檔'), new File(['x'], 'a.zip'));
      expect(await screen.findByRole('alert')).toHaveTextContent('讀不出這個整合包');
    });

    it('counts what it cannot name when a CurseForge pack has no mod list', async () => {
      const manifest = { manifestType: 'minecraftModpack', minecraft: { version: '1.20.1' }, files: [328085, 1, 2].map((projectID) => ({ projectID, fileID: 1 })) };
      const file = new File([(await makeJar({ 'manifest.json': JSON.stringify(manifest) })) as BlobPart], 'pack.zip');
      render(<ImportMods onVersion={vi.fn()} loadCatalog={loadCatalog} loadProjects={loadProjects} />);
      await userEvent.upload(screen.getByLabelText('選擇整合包檔'), file);
      expect(await screen.findByRole('button', { name: '把 1 個加入合併資源包' })).toBeInTheDocument();
      expect(screen.getByText(/另外有 2 個項目找不到對應的翻譯/)).toBeInTheDocument();
    });

    it('also reads mods bundled in the pack', async () => {
      const inner = await makeJar({ 'fabric.mod.json': '{"id":"jei","name":"JEI"}' });
      const file = new File([(await makeJarWith({ 'mods/jei.jar': inner })) as BlobPart], 'instance.zip');
      render(<ImportMods onVersion={vi.fn()} loadCatalog={loadCatalog} loadProjects={vi.fn()} />);
      fireEvent.drop(screen.getByTestId('import-mods'), { dataTransfer: { items: [], files: [file] } });
      expect(await screen.findByRole('link', { name: 'JEI' })).toBeInTheDocument();
    });
  });
});
