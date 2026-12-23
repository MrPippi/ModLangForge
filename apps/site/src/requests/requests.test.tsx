import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createAdminApi } from '../admin/adminApi';
import RequestsPanel from '../admin/RequestsPanel';
import { failure, REVIEWER_ME, routeFetch } from '../admin/testFetch';
import { resetMe } from '../islands/api';
import { platformSearchUrl, prefilledUrl, projectUrl, wantedName, withVote, type ModRequest } from './requestsApi';
import RequestsPage from './RequestsPage';

const ANON = { user: null, csrfToken: 'csrf' };
const item = (over: Partial<ModRequest> = {}): ModRequest =>
  ({ id: 1, platform: 'modrinth', slug: 'sodium', name: 'Sodium', createdAt: '2026-12-23T00:00:00.000Z', votes: 2, voted: false, modId: null, ...over });

beforeEach(() => {
  resetMe();
  window.history.replaceState(null, '', '/requests/');
});

describe('requestsApi helpers', () => {
  it('updates only the voted item and keeps the order', () => {
    const list = [item(), item({ id: 2, voted: true, votes: 1 })];
    expect(withVote(list, 1, true).map((r) => [r.id, r.votes, r.voted])).toEqual([[1, 3, true], [2, 1, true]]);
    expect(withVote(list, 2, false)[1]).toMatchObject({ votes: 0, voted: false });
    expect(withVote(list, 2, true)[1]).toMatchObject({ votes: 1 });
    expect(list[0]?.votes).toBe(2);
  });

  it('builds platform links and reads the wanted name', () => {
    expect(projectUrl(item())).toBe('https://modrinth.com/mod/sodium');
    expect(projectUrl(item({ platform: 'curseforge', slug: 'jei' }))).toBe('https://www.curseforge.com/minecraft/mc-mods/jei');
    expect(platformSearchUrl('modrinth', 'a b&c')).toBe('https://modrinth.com/discover/mods?q=a%20b%26c');
    expect(wantedName('?q=%20Iron%20Chests%20')).toBe('Iron Chests');
    expect(wantedName('')).toBe('');
    expect(prefilledUrl('?url=https%3A%2F%2Fmodrinth.com%2Fmod%2FAANobbMI')).toBe('https://modrinth.com/mod/AANobbMI');
    expect(prefilledUrl('?url=https%3A%2F%2Fevil.test%2Fmod%2Fa')).toBe('');
  });
});

describe('RequestsPage', () => {
  it('lets visitors browse, and asks them to log in for wishing', async () => {
    window.history.replaceState(null, '', '/requests/?q=Iron%20Chests');
    render(<RequestsPage fetchImpl={routeFetch({ 'GET /api/v1/requests': () => ({ requests: [item()] }) }, ANON)} />);
    expect(await screen.findByText('Sodium')).toBeInTheDocument();
    expect(screen.getByText('2 票')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /投票/ })).toBeNull();
    expect(screen.queryByLabelText('模組頁網址')).toBeNull();
    const login = new URL(screen.getByRole<HTMLAnchorElement>('link', { name: '用 Discord 登入' }).href);
    expect(login.pathname).toBe('/api/v1/auth/discord/start');
    // 登入後回到同一頁，並保留想許願的名稱
    expect(wantedName((login.searchParams.get('returnTo') ?? '').replace('/requests/', ''))).toBe('Iron Chests');
    expect(screen.getByRole('link', { name: /在 Modrinth 搜尋/ })).toHaveAttribute('href', 'https://modrinth.com/discover/mods?q=Iron%20Chests');
  });

  it('votes and withdraws the vote', async () => {
    const fetchImpl = routeFetch({
      'GET /api/v1/requests': () => ({ requests: [item()] }),
      'PUT /api/v1/requests/1/vote': () => ({ voted: true }),
      'DELETE /api/v1/requests/1/vote': () => ({ voted: false }),
    });
    render(<RequestsPage fetchImpl={fetchImpl} />);
    await userEvent.click(await screen.findByRole('button', { name: '投票給 Sodium，目前 2 票' }));
    const voted = await screen.findByRole('button', { name: '投票給 Sodium，目前 3 票' });
    expect(voted).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(voted);
    expect(await screen.findByRole('button', { name: '投票給 Sodium，目前 2 票' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('keeps the count and shows the reason when a vote fails', async () => {
    render(<RequestsPage fetchImpl={routeFetch({
      'GET /api/v1/requests': () => ({ requests: [item()] }),
      'PUT /api/v1/requests/1/vote': () => failure('rate_limited', '操作太頻繁了，請稍後再試。', 429),
    })} />);
    await userEvent.click(await screen.findByRole('button', { name: /投票給 Sodium/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('操作太頻繁了');
    expect(screen.getByRole('button', { name: '投票給 Sodium，目前 2 票' })).toBeEnabled();
  });

  it('submits a wish, reloads the list and clears the field', async () => {
    let created = false;
    const fetchImpl = routeFetch({
      'GET /api/v1/requests': () => ({ requests: created ? [item({ votes: 1, voted: true })] : [] }),
      'POST /api/v1/requests': () => { created = true; return { kind: 'requested', id: 1 }; },
    });
    render(<RequestsPage fetchImpl={fetchImpl} />);
    expect(await screen.findByText('還沒有人許願，來當第一個吧。')).toBeInTheDocument();
    const field = screen.getByLabelText('模組頁網址');
    await userEvent.type(field, ' https://modrinth.com/mod/sodium ');
    await userEvent.click(screen.getByRole('button', { name: '許願' }));
    expect(await screen.findByText('Sodium')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('已收到你的許願');
    expect(field).toHaveValue('');
    const post = fetchImpl.mock.calls.find(([, i]) => i?.method === 'POST');
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ url: 'https://modrinth.com/mod/sodium' });
  });

  it('fills in the address passed from a modpack import', async () => {
    window.history.replaceState(null, '', '/requests/?url=https%3A%2F%2Fmodrinth.com%2Fmod%2FAANobbMI');
    render(<RequestsPage fetchImpl={routeFetch({ 'GET /api/v1/requests': () => ({ requests: [] }) })} />);
    expect(await screen.findByLabelText('模組頁網址')).toHaveValue('https://modrinth.com/mod/AANobbMI');
  });

  it('links to the mod page when covered, and keeps the text after an error', async () => {
    let reply: unknown = failure('invalid_url', '請貼上 Modrinth 或 CurseForge 的模組頁網址。');
    render(<RequestsPage fetchImpl={routeFetch({ 'GET /api/v1/requests': () => ({ requests: [] }), 'POST /api/v1/requests': () => reply })} />);
    const field = await screen.findByLabelText('模組頁網址');
    await userEvent.type(field, 'abc');
    await userEvent.click(screen.getByRole('button', { name: '許願' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('請貼上');
    expect(field).toHaveValue('abc');
    reply = { kind: 'covered', modId: 'create' };
    await userEvent.click(screen.getByRole('button', { name: '許願' }));
    expect(await screen.findByRole('link', { name: '查看模組頁' })).toHaveAttribute('href', '/mods/create/');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('lists covered wishes separately without a vote button', async () => {
    render(<RequestsPage fetchImpl={routeFetch({ 'GET /api/v1/requests': () => ({ requests: [item({ modId: 'sodium' }), item({ id: 2, name: 'Lithium', slug: 'lithium' })] }) })} />);
    const covered = (await screen.findByRole('heading', { name: '許願後已收錄（1）' })).closest('section')!;
    expect(within(covered).getByRole('link', { name: 'Sodium' })).toHaveAttribute('href', '/mods/sodium/');
    expect(within(covered).queryByRole('button')).toBeNull();
    expect(screen.getByRole('heading', { name: '想要的模組（1）' })).toBeInTheDocument();
  });

  it('offers a retry when the list cannot be loaded', async () => {
    let ok = false;
    render(<RequestsPage fetchImpl={routeFetch({ 'GET /api/v1/requests': () => (ok ? { requests: [item()] } : failure('x', 'x', 500)) })} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('許願清單載入失敗');
    ok = true;
    await userEvent.click(screen.getByRole('button', { name: '重試' }));
    expect(await screen.findByText('Sodium')).toBeInTheDocument();
  });
});

describe('RequestsPanel', () => {
  it('hides and restores a request', async () => {
    let status = 'open';
    const fetchImpl = routeFetch({
      'GET /api/v1/admin/requests': () => ({ requests: [{ ...item(), status }] }),
      'POST /api/v1/admin/requests/1/status': (_u, init) => { status = (JSON.parse(String(init?.body)) as { status: string }).status; return { status }; },
    }, REVIEWER_ME);
    render(<RequestsPanel api={createAdminApi(fetchImpl)} />);
    await userEvent.click(await screen.findByRole('button', { name: '隱藏 Sodium' }));
    expect(await screen.findByText('已隱藏')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '恢復 Sodium' }));
    await waitFor(() => expect(screen.queryByText('已隱藏')).toBeNull());
  });

  it('shows load and save errors', async () => {
    const api = createAdminApi(routeFetch({
      'GET /api/v1/admin/requests': () => ({ requests: [{ ...item(), status: 'open' }] }),
      'POST /api/v1/admin/requests/1/status': () => failure('request_not_found', '找不到這個許願。', 404),
    }));
    render(<RequestsPanel api={api} />);
    await userEvent.click(await screen.findByRole('button', { name: '隱藏 Sodium' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('找不到這個許願。');
  });
});
