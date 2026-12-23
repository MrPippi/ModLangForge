import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RevisionsBody } from '../lib/revision';
import { DOWNLOAD_LOG_KEY, type DownloadRecord, forgetDownload, localDate, logDownload, readDownloads, recordKey } from './downloadLog';
import DownloadPanel from './DownloadPanel';
import { findUpdates } from './packUpdates';
import UpdateNotice from './UpdateNotice';
import { UpdatesPanel } from './UpdatesPanel';

const mod = (id: string, revision = 'old') => ({ id, name: id.toUpperCase(), revision: { all: revision, used: revision } });
const mods = (ids: string[], mcVersion = '1.20.1', revision = 'old'): DownloadRecord => ({ kind: 'mods', mcVersion, date: '2026-12-01', mods: ids.map((id) => mod(id, revision)) });
const revisions: RevisionsBody = { version: 1, mods: { create: { '*': 'new' }, jei: { '*': 'old' }, both: { '*': 'new', '1.20.1': 'old' } }, modpacks: { pack: { own: 'new', mods: ['jei'] } } };
const load = async () => revisions;

const apiBody = (id: string) => ({
  version: 1,
  meta: {
    modId: id, name: id.toUpperCase(), aliases: [], summary: 's', authors: ['a'], links: { modrinth: `https://modrinth.com/mod/${id}` },
    mcVersions: ['1.20.1'], loaders: ['forge'], format: 'json', sourceVersions: [{ mcVersion: '1.20.1', loader: 'forge' }],
    translation: { status: 'partial', license: 'CC-BY-SA-4.0', source: { name: 'x', url: null }, contributors: [] }, updatedAt: '2026-10-15',
  },
  en_us: { a: 'Apple' }, zh_tw: { a: '蘋果' }, revisions: { '*': 'new' },
});
const stubApi = () => vi.stubGlobal('fetch', vi.fn(async (url: string) => {
  const id = /mods\/(.+)\.json$/.exec(url)?.[1] ?? '';
  return id === 'gone' ? { ok: false, status: 404, json: async () => ({}) } : { ok: true, status: 200, json: async () => apiBody(id) };
}));

afterEach(() => vi.unstubAllGlobals());

describe('download log', () => {
  it('replaces the record of the same pack and keeps others', () => {
    logDownload(mods(['create']));
    logDownload(mods(['create', 'jei']));
    logDownload(mods(['create', 'both']));
    logDownload(mods(['create'], '1.21.1'));
    expect(readDownloads().map(recordKey)).toEqual(['mod:create@1.21.1', 'merged@1.20.1', 'mod:create@1.20.1']);
    forgetDownload('merged@1.20.1');
    expect(readDownloads()).toHaveLength(2);
  });

  it('drops damaged records', () => {
    localStorage.setItem(DOWNLOAD_LOG_KEY, JSON.stringify([mods(['create']), { kind: 'mods', mods: [] }, { ...mods(['BAD ID']) }, 3]));
    expect(readDownloads()).toEqual([mods(['create'])]);
    localStorage.setItem(DOWNLOAD_LOG_KEY, '{oops');
    expect(readDownloads()).toEqual([]);
  });

  it('formats local dates', () => {
    expect(localDate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('findUpdates', () => {
  it('reports changed mods for the downloaded version only', () => {
    const [update, ...rest] = findUpdates([mods(['create', 'jei', 'both', 'removed']), mods(['both']), mods(['jei'])], revisions);
    expect(rest).toEqual([]);
    expect(update?.changed.map((m) => m.id)).toEqual(['create']);
  });

  it('reports modpacks whose mods, own text or mod list changed', () => {
    const pack = (own: string, ids: string[], id = 'pack'): DownloadRecord => ({ kind: 'modpack', id, name: id, own, mcVersion: '1.20.1', date: '2026-12-01', mods: ids.map((m) => mod(m)) });
    const count = (record: DownloadRecord) => findUpdates([record], revisions).length;
    expect(count(pack('new', ['jei']))).toBe(0);
    expect(count(pack('old', ['jei']))).toBe(1);
    expect(count(pack('new', ['jei', 'create']))).toBe(1);
    expect(count(pack('new', []))).toBe(1);
    expect(count(pack('old', ['jei'], 'gone'))).toBe(0);
  });
});

describe('UpdatesPanel', () => {
  it('never asks the server when nothing was downloaded', () => {
    const spy = vi.fn(load);
    const { container } = render(<UpdatesPanel load={spy} />);
    expect(container).toBeEmptyDOMElement();
    expect(spy).not.toHaveBeenCalled();
  });

  it('downloads the same pack again and stops reminding', async () => {
    stubApi();
    logDownload(mods(['create', 'jei', 'gone']));
    const onSave = vi.fn();
    render(<UpdatesPanel load={load} onSave={onSave} />);
    expect(await screen.findByText('合併資源包（3 個模組）')).toBeInTheDocument();
    expect(screen.getByText('有新翻譯：CREATE')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^重新下載/ }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('已重新下載 ModLangForge-zh_tw-1.20.1.zip'), { timeout: 5000 });
    expect(onSave).toHaveBeenCalledOnce();
    expect(screen.queryByText(/合併資源包（/)).not.toBeInTheDocument();
    expect(readDownloads()).toEqual([{ ...mods(['create', 'jei'], '1.20.1', 'new'), date: localDate() }]);
  });

  it('can be dismissed', async () => {
    logDownload(mods(['create']));
    render(<UpdatesPanel load={load} />);
    await userEvent.click(await screen.findByRole('button', { name: '不再提醒 CREATE' }));
    expect(screen.queryByText('下載過的資源包有新翻譯')).not.toBeInTheDocument();
    expect(readDownloads()).toEqual([]);
  });
});

describe('UpdateNotice', () => {
  it('links to the merged pack page', async () => {
    logDownload(mods(['create']));
    render(<UpdateNotice load={load} />);
    expect(await screen.findByText(/你下載過的 1 個資源包有新翻譯/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '查看並重新下載' })).toHaveAttribute('href', '/pack/');
  });
});

describe('DownloadPanel reminder', () => {
  it('tells returning players about new translations until they download again', async () => {
    stubApi();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }));
    render(<DownloadPanel modId="create" mcVersions={['1.20.1']} revisions={{ '*': 'new' }} />);
    expect(screen.queryByText(/之後有新翻譯/)).not.toBeInTheDocument();
    act(() => logDownload(mods(['create'])));
    expect(screen.getByText(/你在 2026 年 12 月 1 日下載過 1\.20\.1 的資源包/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /下載資源包/ }));
    await waitFor(() => expect(readDownloads()[0]).toMatchObject({ mods: [{ id: 'create', revision: { all: 'new', used: 'new' } }] }), { timeout: 5000 });
    expect(screen.queryByText(/之後有新翻譯/)).not.toBeInTheDocument();
  });
});
