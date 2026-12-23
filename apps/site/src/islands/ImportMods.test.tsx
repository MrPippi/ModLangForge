import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
});
