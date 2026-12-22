import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCart } from './cartStore';
import DownloadPanel from './DownloadPanel';
import { readGameVersion, rememberGameVersion } from './gameVersion';

const payload = {
  version: 1,
  meta: {
    modId: 'create', name: 'Create', aliases: [], summary: 's', authors: ['a'], links: { modrinth: 'https://modrinth.com/mod/create' },
    mcVersions: ['1.21.1', '1.20.1'], loaders: ['forge'], format: 'json', sourceVersions: [{ mcVersion: '1.21.1', loader: 'forge' }],
    translation: { status: 'partial', license: 'CC-BY-SA-4.0', source: { name: 'x', url: null }, contributors: [] }, updatedAt: '2026-10-15',
  },
  en_us: { a: 'Apple' }, zh_tw: { a: '蘋果' },
};

beforeEach(() => {
  useCart.setState({ items: [], hydrated: false });
  vi.unstubAllGlobals();
});

describe('DownloadPanel', () => {
  it('defaults to the newest version and toggles the cart', async () => {
    render(<DownloadPanel modId="create" mcVersions={['1.20.1', '1.21.1']} />);
    expect(screen.getByLabelText('Minecraft 版本')).toHaveValue('1.21.1');
    await userEvent.click(screen.getByRole('button', { name: /加入合併資源包/ }));
    expect(useCart.getState().items).toEqual(['create']);
    await userEvent.click(screen.getByRole('button', { name: /已在合併資源包/ }));
    expect(useCart.getState().items).toEqual([]);
  });

  it('defaults to 1.21.1 when the mod lists it alongside 26.x', () => {
    render(<DownloadPanel modId="create" mcVersions={['26.3', '1.21.1', '1.20.1']} />);
    expect(screen.getByLabelText('Minecraft 版本')).toHaveValue('1.21.1');
  });

  it('defaults to the newest version when no preferred one is listed', () => {
    render(<DownloadPanel modId="create" mcVersions={['1.21.10', '26.3']} />);
    expect(screen.getByLabelText('Minecraft 版本')).toHaveValue('26.3');
  });

  it('starts from the version the player picked before', async () => {
    const { unmount } = render(<DownloadPanel modId="create" mcVersions={['1.21.1', '1.20.1']} />);
    await userEvent.selectOptions(screen.getByLabelText('Minecraft 版本'), '1.20.1');
    unmount();
    render(<DownloadPanel modId="jei" mcVersions={['1.21.1', '1.20.1']} />);
    expect(screen.getByLabelText('Minecraft 版本')).toHaveValue('1.20.1');
  });

  it('says so when the mod lacks the remembered version, and does not forget that version', async () => {
    rememberGameVersion('1.20.1');
    render(<DownloadPanel modId="create" mcVersions={['1.21.1', '1.19.2']} />);
    expect(screen.getByLabelText('Minecraft 版本')).toHaveValue('1.21.1');
    expect(screen.getByText(/沒有 1\.20\.1 的翻譯/)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Minecraft 版本'), '1.19.2');
    expect(readGameVersion()).toBe('1.20.1');
  });

  it('shows how to install after a successful download', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => payload })));
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }));
    render(<DownloadPanel modId="create" mcVersions={['1.21.1', '1.20.1']} />);
    expect(screen.queryByText('下載完成，接下來')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /下載資源包/ }));
    expect(await screen.findByText('下載完成，接下來', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(/你下載的是 1\.21\.1 用的資源包/)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Minecraft 版本'), '1.20.1');
    expect(screen.getByText(/你下載的是 1\.21\.1 用的資源包/)).toBeInTheDocument();
  });

  it('shows an error with retry when download fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })));
    render(<DownloadPanel modId="create" mcVersions={['1.20.1']} />);
    await userEvent.click(screen.getByRole('button', { name: /下載資源包/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('下載失敗');
    expect(screen.getByRole('button', { name: '重試' })).toBeInTheDocument();
  });
});
