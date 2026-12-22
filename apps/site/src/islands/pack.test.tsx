import JSZip from 'jszip';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CART_STORAGE_KEY, useCart } from './cartStore';
import { buildPack, fetchModData, packFileName, type ModPayload } from './downloadPack';
import { readGameVersion, rememberGameVersion } from './gameVersion';
import PackPage from './PackPage';
import { pickCommonVersion, sortVersions } from './pickVersion';

const meta = (modId: string, mcVersions: string[], format: 'json' | 'lang' = 'json') => ({
  modId, name: modId.toUpperCase(), aliases: [], summary: 's', authors: ['a'],
  links: { modrinth: `https://modrinth.com/mod/${modId}` }, mcVersions, loaders: ['forge'], format,
  sourceVersions: [{ mcVersion: mcVersions[0], loader: 'forge' }],
  translation: { status: 'partial', license: 'CC-BY-SA-4.0', source: { name: 'x', url: null }, contributors: [] },
  updatedAt: '2026-10-15',
});

const body = (modId: string, mcVersions: string[], format: 'json' | 'lang' = 'json') => ({
  version: 1, meta: meta(modId, mcVersions, format), en_us: { a: 'Apple', b: 'Banana' }, zh_tw: { a: '蘋果' },
});

function fakeFetch(bodies: Record<string, unknown>) {
  return vi.fn(async (url: string) => {
    const id = /mods\/(.+)\.json$/.exec(url)?.[1] ?? '';
    const found = bodies[id];
    return { ok: found !== undefined, status: found === undefined ? 404 : 200, json: async () => found };
  });
}

beforeEach(() => {
  useCart.setState({ items: [], hydrated: false });
});

describe('pickCommonVersion / sortVersions', () => {
  it('picks the newest common version', () => {
    expect(pickCommonVersion([['1.20.1', '1.21.1'], ['1.21.1', '1.20.1', '1.19.2']])).toEqual({ version: '1.21.1', fallback: false });
  });

  it('falls back to default when nothing is shared', () => {
    expect(pickCommonVersion([['1.12.2'], ['1.21.1']])).toEqual({ version: '1.20.1', fallback: true });
  });

  it('handles empty input and sorts newest first', () => {
    expect(pickCommonVersion([])).toEqual({ version: '1.20.1', fallback: false });
    expect(sortVersions(['1.12.2', 'x', '1.21.1', '1.12.2'])).toEqual(['1.21.1', '1.12.2', 'x']);
  });

  it('puts 26.x before 1.21.x', () => {
    expect(sortVersions(['1.21.1', '26.1', '1.21.10', '26.3', '1.21.9'])).toEqual(['26.3', '26.1', '1.21.10', '1.21.9', '1.21.1']);
    expect(pickCommonVersion([['1.21.1', '26.3'], ['26.3', '1.21.10']])).toEqual({ version: '26.3', fallback: false });
  });
});

describe('preferred default versions', () => {
  it('prefers 1.21.1, then 1.20.1, over newer shared versions', () => {
    expect(pickCommonVersion([['26.3', '1.21.1', '1.20.1'], ['26.3', '1.21.1']])).toEqual({ version: '1.21.1', fallback: false });
    expect(pickCommonVersion([['26.3', '1.20.1'], ['26.3', '1.20.1', '1.19.2']])).toEqual({ version: '1.20.1', fallback: false });
  });

  it('uses the newest shared version when no preferred one is shared', () => {
    expect(pickCommonVersion([['26.3', '1.21.10'], ['26.3', '1.21.10', '1.19.2']])).toEqual({ version: '26.3', fallback: false });
  });
});

describe('cart store', () => {
  it('persists to localStorage and ignores duplicates', () => {
    useCart.getState().add('create');
    useCart.getState().add('create');
    useCart.getState().add('jei');
    useCart.getState().remove('create');
    expect(JSON.parse(localStorage.getItem(CART_STORAGE_KEY) ?? '[]')).toEqual(['jei']);
  });

  it.each([['not json'], ['{"a":1}'], ['[1, "ok", "BAD ID", "ok"]']])('hydrates safely from %s', (raw) => {
    localStorage.setItem(CART_STORAGE_KEY, raw);
    useCart.getState().hydrate();
    expect(useCart.getState().items).toEqual(raw.startsWith('[') ? ['ok'] : []);
  });
});

describe('PackPage progress', () => {
  it('never rounds an incomplete mod up to 100%', async () => {
    const en = Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`k${i}`, 'x']));
    const zh = Object.fromEntries(Object.keys(en).slice(1).map((k) => [k, '中']));
    localStorage.setItem(CART_STORAGE_KEY, '["create"]');
    render(<PackPage fetchImpl={fakeFetch({ create: { ...body('create', ['1.20.1']), en_us: en, zh_tw: zh } })} />);
    expect(await screen.findByRole('img', { name: '翻譯完成度 99%' })).toBeInTheDocument();
  });
});

describe('downloadPack', () => {
  it('fetches and validates payloads; 404 → null', async () => {
    const f = fakeFetch({ create: body('create', ['1.20.1']), bad: { meta: {}, en_us: {}, zh_tw: {} } });
    expect((await fetchModData('create', f))?.meta.modId).toBe('create');
    expect(f).toHaveBeenCalledWith('/api/v1/mods/create.json', { signal: expect.any(AbortSignal) });
    expect(await fetchModData('missing', f)).toBeNull();
    await expect(fetchModData('bad', f)).rejects.toThrow();
  });

  it('names files and builds merged zip with legacy .lang naming', async () => {
    expect(packFileName(['create'], '1.20.1')).toBe('create-zh_tw-1.20.1.zip');
    expect(packFileName(['a', 'b'], '1.21.1')).toBe('ModLangForge-zh_tw-1.21.1.zip');
    const f = fakeFetch({ create: body('create', ['1.20.1']), old: body('old', ['1.12.2'], 'lang') });
    const payloads = [await fetchModData('create', f), await fetchModData('old', f)] as ModPayload[];
    const result = await buildPack(payloads, '1.12.2');
    const zip = await JSZip.loadAsync(await result.blob.arrayBuffer());
    expect(await zip.file('assets/old/lang/zh_tw.lang')?.async('string')).toBe('a=蘋果\n');
    expect(JSON.parse((await zip.file('pack.mcmeta')?.async('string')) ?? '{}').pack.pack_format).toBe(3);
  });

  it('leaves out untranslated keys, so English never replaces the translation built into the mod', async () => {
    const payloads = [await fetchModData('create', fakeFetch({ create: body('create', ['1.20.1']) }))] as ModPayload[];
    const zip = await JSZip.loadAsync(await (await buildPack(payloads, '1.20.1')).blob.arrayBuffer());
    expect(JSON.parse((await zip.file('assets/create/lang/zh_tw.json')?.async('string')) ?? 'null')).toEqual({ a: '蘋果' });
  });

  it('leaves out keys the chosen version does not need, so the mod uses its built-in translation', async () => {
    const withBuiltin = {
      ...body('bop', ['26.1', '1.21.1']),
      meta: { ...meta('bop', ['26.1', '1.21.1']), sourceVersions: [
        { mcVersion: '26.1', loader: 'neoforge', missingKeys: ['a'] },
        { mcVersion: '26.1', loader: 'fabric', missingKeys: ['a'] },
        { mcVersion: '1.21.1', loader: 'forge', missingKeys: [] },
      ] },
    };
    const payloads = [await fetchModData('bop', fakeFetch({ bop: withBuiltin }))] as ModPayload[];
    const lang = async (mc: string) => JSON.parse((await (await JSZip.loadAsync(await (await buildPack(payloads, mc)).blob.arrayBuffer()))
      .file('assets/bop/lang/zh_tw.json')?.async('string')) ?? '{}');
    expect(await lang('26.1')).toEqual({});
    expect(await lang('1.21.1')).toEqual({ a: '蘋果' });
  });

  it('builds a 1.21.10 pack with min_format and max_format', async () => {
    const payloads = [await fetchModData('create', fakeFetch({ create: body('create', ['1.21.10']) }))] as ModPayload[];
    const result = await buildPack(payloads, '1.21.10');
    expect(result.fileName).toBe('create-zh_tw-1.21.10.zip');
    const meta = JSON.parse((await (await JSZip.loadAsync(await result.blob.arrayBuffer())).file('pack.mcmeta')?.async('string')) ?? '{}');
    expect(meta.pack).toMatchObject({ min_format: [69, 0], max_format: [69, 0] });
    expect(meta.pack).not.toHaveProperty('pack_format');
  });
});

describe('PackPage', () => {
  it('shows empty state', async () => {
    render(<PackPage fetchImpl={fakeFetch({})} onSave={vi.fn()} />);
    expect(await screen.findByText(/合併資源包是空的/)).toBeInTheDocument();
  });

  it('lists mods, marks removed ones and downloads the rest', async () => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(['create', 'gone', 'jei']));
    const onSave = vi.fn();
    render(<PackPage fetchImpl={fakeFetch({ create: body('create', ['1.20.1', '1.21.1']), jei: body('jei', ['1.21.1']) })} onSave={onSave} />);
    expect(await screen.findByText('此模組已下架')).toBeInTheDocument();
    expect(await screen.findByText('CREATE')).toBeInTheDocument();
    expect(screen.getByLabelText('Minecraft 版本')).toHaveValue('1.21.1');
    await userEvent.click(screen.getByRole('button', { name: '下載合併資源包（2 個模組）' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    expect(onSave.mock.calls[0]?.[0].fileName).toBe('ModLangForge-zh_tw-1.21.1.zip');
  });

  it('fetches each mod only once even when responses arrive slowly', async () => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(['create', 'jei', 'old']));
    const resolvers = new Map<string, () => void>();
    const inner = fakeFetch({ create: body('create', ['1.20.1']), jei: body('jei', ['1.20.1']), old: body('old', ['1.20.1']) });
    const slowFetch = vi.fn((url: string) => new Promise<Awaited<ReturnType<typeof inner>>>((resolve) => {
      resolvers.set(url, () => void inner(url).then(resolve));
    }));
    render(<PackPage fetchImpl={slowFetch} onSave={vi.fn()} />);
    await waitFor(() => expect(resolvers.size).toBe(3));
    for (const resolve of [...resolvers.values()]) {
      resolve();
      await new Promise((r) => setTimeout(r, 10));
    }
    await screen.findByText('OLD');
    expect(slowFetch).toHaveBeenCalledTimes(3);
  });

  it('warns when selected mods share no version until the user picks one', async () => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(['a', 'b']));
    render(<PackPage fetchImpl={fakeFetch({ a: body('a', ['1.16.5']), b: body('b', ['1.21.1']) })} onSave={vi.fn()} />);
    expect(await screen.findByText(/沒有都支援的 Minecraft 版本/)).toBeInTheDocument();
    expect(screen.getByLabelText('Minecraft 版本')).toHaveValue('1.20.1');
    await userEvent.selectOptions(screen.getByLabelText('Minecraft 版本'), '1.21.1');
    expect(screen.queryByText(/沒有都支援的 Minecraft 版本/)).not.toBeInTheDocument();
  });

  it('uses the version the player picked before, even when some mods lack it', async () => {
    rememberGameVersion('1.20.1');
    localStorage.setItem(CART_STORAGE_KEY, '["create","jei"]');
    render(<PackPage fetchImpl={fakeFetch({ create: body('create', ['1.21.1', '1.20.1']), jei: body('jei', ['1.21.1']) })} />);
    await screen.findByText('JEI');
    expect(screen.getByLabelText('Minecraft 版本')).toHaveValue('1.20.1');
    await userEvent.selectOptions(screen.getByLabelText('Minecraft 版本'), '1.21.1');
    expect(readGameVersion()).toBe('1.21.1');
  });

  it('shows how to install after downloading', async () => {
    localStorage.setItem(CART_STORAGE_KEY, '["create"]');
    render(<PackPage fetchImpl={fakeFetch({ create: body('create', ['1.20.1']) })} onSave={vi.fn()} />);
    await screen.findByText('CREATE');
    await userEvent.click(screen.getByRole('button', { name: /下載合併資源包/ }));
    expect(await screen.findByText(/你下載的是 1\.20\.1 用的資源包/)).toBeInTheDocument();
  });

  it('blocks download while mods are loading', async () => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(['create', 'jei']));
    const inner = fakeFetch({ create: body('create', ['1.20.1']) });
    const partial = vi.fn((url: string) => (url.includes('jei') ? new Promise<never>(() => {}) : inner(url)));
    render(<PackPage fetchImpl={partial} onSave={vi.fn()} />);
    await screen.findByText('CREATE');
    expect(screen.getByRole('button', { name: /下載合併資源包/ })).toBeDisabled();
  });

  it('blocks download on fetch errors and lets the user retry', async () => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(['create', 'jei']));
    let failJei = true;
    const inner = fakeFetch({ create: body('create', ['1.20.1']), jei: body('jei', ['1.20.1']) });
    const flaky = vi.fn(async (url: string) => {
      if (url.includes('jei') && failJei) return { ok: false, status: 500, json: async () => ({}) };
      return inner(url);
    });
    const onSave = vi.fn();
    render(<PackPage fetchImpl={flaky} onSave={onSave} />);
    expect(await screen.findByText('有 1 個模組讀取失敗，請重試或移除後再下載。')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /下載合併資源包/ })).toBeDisabled();
    failJei = false;
    await userEvent.click(screen.getByRole('button', { name: '重試' }));
    await screen.findByText('JEI');
    await userEvent.click(screen.getByRole('button', { name: '下載合併資源包（2 個模組）' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  });

  it('warns when there is no common version and lets the user remove items', async () => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(['create', 'old']));
    render(<PackPage fetchImpl={fakeFetch({ create: body('create', ['1.21.1']), old: body('old', ['1.12.2']) })} onSave={vi.fn()} />);
    expect(await screen.findByText(/沒有都支援的 Minecraft 版本/)).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: '移除' })[1]!);
    await waitFor(() => expect(screen.queryByText(/沒有都支援的 Minecraft 版本/)).not.toBeInTheDocument());
    expect(useCart.getState().items).toEqual(['create']);
  });

  it('includes translated guide files and rejects malformed guide payloads', async () => {
    const guide = {
      files: { 'guide/en_us/entries/intro.json': JSON.stringify({ name: 'Intro', pages: [{ type: 'patchouli:text', text: 'Hello' }] }) },
      zh_tw: { 'guide/entries/intro.json#pages/0/text': '你好' },
    };
    const f = fakeFetch({
      create: { ...body('create', ['1.20.1']), guide },
      broken: { ...body('broken', ['1.20.1']), guide: { files: 'x', zh_tw: {} } },
    });
    const payload = await fetchModData('create', f);
    expect(payload?.guide).toEqual(guide);
    const zip = await JSZip.loadAsync(await (await buildPack([payload as ModPayload], '1.20.1')).blob.arrayBuffer());
    const page = JSON.parse((await zip.file('assets/create/patchouli_books/guide/zh_tw/entries/intro.json')?.async('string')) ?? '{}');
    expect(page).toEqual({ name: 'Intro', pages: [{ type: 'patchouli:text', text: '你好' }] });
    await expect(fetchModData('broken', f)).rejects.toThrow('Invalid guide payload for broken');
  });

  it('never writes guide files outside the book folder, even with a tampered payload', async () => {
    const page = JSON.stringify({ name: 'Evil', pages: [] });
    const guide = {
      files: {
        'guide/en_us/entries/ok.json': JSON.stringify({ name: 'Ok', pages: [] }),
        '../../evil/en_us/entries/x.json': page,
        'guide/en_us/../../../escape.json': page,
        '/abs/en_us/entries/x.json': page,
      },
      zh_tw: {},
    };
    const payload = await fetchModData('create', fakeFetch({ create: { ...body('create', ['1.20.1']), guide } }));
    const zip = await JSZip.loadAsync(await (await buildPack([payload as ModPayload], '1.20.1')).blob.arrayBuffer());
    const names = Object.keys(zip.files);
    expect(names.some((n) => n.includes('..') || n.includes('evil') || n.includes('escape') || n.startsWith('/'))).toBe(false);
  });

  it('rejects guide payloads that are implausibly large', async () => {
    const files = Object.fromEntries(Array.from({ length: 5001 }, (_, i) => [`guide/en_us/entries/${i}.json`, '{}']));
    const f = fakeFetch({ big: { ...body('big', ['1.20.1']), guide: { files, zh_tw: {} } } });
    await expect(fetchModData('big', f)).rejects.toThrow('Invalid guide payload for big');
  });

  it('treats payloads without a guide as having none', async () => {
    const payload = await fetchModData('create', fakeFetch({ create: body('create', ['1.20.1']) }));
    expect(payload).not.toHaveProperty('guide');
  });
});
