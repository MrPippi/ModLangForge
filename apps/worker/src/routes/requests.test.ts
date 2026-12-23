import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REQUEST_LIMITS } from '@mlf/core/request';
import { createApp, type AppDeps } from '../app';
import { createD1Repos } from '../repo';
import { createUser, writeHeaders } from '../testAuth';
import { disposeTestDb, resetDb, testDb } from '../testDb';
import { readJson, testDeps } from '../testDeps';
import { testEnv } from '../testEnv';

let db: D1Database;
beforeEach(async () => {
  db = await testDb();
  await resetDb(db);
});
afterAll(disposeTestDb);
afterEach(() => vi.restoreAllMocks());

type User = { readonly id: number; readonly sessionVersion: number };
interface Listed { readonly id: number; readonly name: string; readonly votes: number; readonly voted: boolean; readonly modId: string | null }

const project = (over: Record<string, unknown> = {}, status = 200) =>
  vi.fn(async (..._args: Parameters<AppDeps['fetch']>) => new Response(JSON.stringify({ slug: 'Sodium', title: 'Sodium', project_type: 'mod', ...over }), { status }));

function setup(over: Partial<AppDeps> = {}) {
  const fetchImpl = project();
  const app = createApp(testDeps({ fetch: fetchImpl, ...over }));
  const send = async (method: string, path: string, user?: User, body?: unknown) =>
    app.request(path, { method, headers: { ...(await writeHeaders(user)), 'CF-Connecting-IP': '1.2.3.4' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, testEnv({ DB: db }));
  return {
    fetchImpl, send,
    wish: (user: User | undefined, url = 'https://modrinth.com/mod/sodium') => send('POST', '/api/v1/requests', user, { url }),
    list: async (user?: User) => (await readJson<{ requests: Listed[] }>(await send('GET', '/api/v1/requests', user))).data.requests,
  };
}

const codeOf = async (res: Response) => [res.status, (await readJson(res)).error?.code];

describe('POST /api/v1/requests', () => {
  it('creates a request with the platform name and one vote, without exposing who asked', async () => {
    const { wish, list, fetchImpl } = setup();
    const user = await createUser(db);
    expect((await wish(user, 'https://modrinth.com/mod/AANobbMI')).status).toBe(201);
    expect(String(fetchImpl.mock.calls[0]?.[0])).toBe('https://modrinth.test/v2/project/AANobbMI');
    const [first] = await list(user);
    expect(first).toEqual({ id: expect.any(Number), platform: 'modrinth', slug: 'sodium', name: 'Sodium', createdAt: expect.any(String), votes: 1, voted: true, modId: null });
    expect((await list())[0]?.voted).toBe(false);
  });

  it('adds a vote instead of a duplicate, and asks the platform only once', async () => {
    const { wish, list, fetchImpl } = setup();
    const [a, b] = [await createUser(db), await createUser(db)];
    for (const user of [a, a, b]) await wish(user);
    expect(await list()).toMatchObject([{ votes: 2 }]);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it('uses the slug as the name for CurseForge without any lookup', async () => {
    const { wish, list, fetchImpl } = setup();
    await wish(await createUser(db), 'https://www.curseforge.com/minecraft/mc-mods/some-mod');
    expect(await list()).toMatchObject([{ name: 'some-mod' }]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('points to the mod page when the mod is already covered, also by project id', async () => {
    const { wish, list } = setup({ fetch: project({ slug: 'create' }) });
    const user = await createUser(db);
    for (const url of ['https://modrinth.com/mod/create', 'https://modrinth.com/mod/LNytGWDc']) {
      expect((await readJson(await wish(user, url))).data).toEqual({ kind: 'covered', modId: 'create' });
    }
    expect(await list()).toEqual([]);
  });

  it('rejects anonymous users, bad links, unknown projects and platform failures', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = await createUser(db);
    expect(await codeOf(await setup().wish(undefined))).toEqual([401, 'login_required']);
    expect(await codeOf(await setup().wish(user, 'https://evil.test/mod/sodium'))).toEqual([400, 'invalid_url']);
    expect(await codeOf(await setup({ fetch: project({}, 404) }).wish(user))).toEqual([404, 'project_not_found']);
    expect(await codeOf(await setup({ fetch: project({ project_type: 'modpack' }) }).wish(user))).toEqual([404, 'project_not_found']);
    expect(await codeOf(await setup({ fetch: project({}, 500) }).wish(user))).toEqual([502, 'modrinth_failed']);
    expect(await codeOf(await setup({ fetch: async () => { throw new Error('offline'); } }).wish(user))).toEqual([502, 'modrinth_failed']);
    expect(await setup().list()).toEqual([]);
  });

  it('honours blocks and the hourly limit', async () => {
    const { wish } = setup();
    const [blocked, busy] = [await createUser(db), await createUser(db)];
    await createD1Repos(db).blocks.add(`user:${blocked.id}`, null, '2026-10-15T00:00:00.000Z');
    expect(await codeOf(await wish(blocked))).toEqual([403, 'blocked']);
    for (let i = 0; i < REQUEST_LIMITS.createPerHour; i++) await wish(busy);
    expect(await codeOf(await wish(busy))).toEqual([429, 'rate_limited']);
  });
});

describe('votes', () => {
  it('counts one vote per user and can be withdrawn', async () => {
    const { wish, list, send } = setup();
    const [a, b] = [await createUser(db), await createUser(db)];
    await wish(a);
    const id = (await list())[0]!.id;
    for (let i = 0; i < 2; i++) expect((await send('PUT', `/api/v1/requests/${id}/vote`, b)).status).toBe(200);
    expect(await list(b)).toMatchObject([{ votes: 2, voted: true }]);
    await send('DELETE', `/api/v1/requests/${id}/vote`, b);
    expect(await list(b)).toMatchObject([{ votes: 1, voted: false }]);
  });

  it('sorts by votes, ignores banned voters and drops requests without votes', async () => {
    const { wish, list, send } = setup();
    const [a, b, banned] = [await createUser(db), await createUser(db), await createUser(db)];
    const cf = (slug: string) => `https://www.curseforge.com/minecraft/mc-mods/${slug}`;
    await wish(a, cf('one'));
    await wish(a, cf('two'));
    await wish(b, cf('two'));
    await wish(banned, cf('one'));
    await wish(banned, cf('only-banned'));
    await db.prepare('UPDATE users SET banned = 1 WHERE id = ?').bind(banned.id).run();
    expect((await list()).map((r) => [r.name, r.votes])).toEqual([['two', 2], ['one', 1]]);
    await send('DELETE', `/api/v1/requests/${(await list())[1]!.id}/vote`, a);
    expect((await list()).map((r) => r.name)).toEqual(['two']);
  });

  it('rejects anonymous votes, unknown requests and bad ids', async () => {
    const { send } = setup();
    const user = await createUser(db);
    expect(await codeOf(await send('PUT', '/api/v1/requests/1/vote'))).toEqual([401, 'login_required']);
    expect(await codeOf(await send('PUT', '/api/v1/requests/999/vote', user))).toEqual([404, 'request_not_found']);
    expect(await codeOf(await send('PUT', '/api/v1/requests/x/vote', user))).toEqual([400, 'invalid_body']);
    expect((await send('GET', '/api/v1/requests/1/vote', user)).status).toBe(405);
  });
});

it('marks a request as covered once the mod is in the catalog', async () => {
  await setup().wish(await createUser(db));
  const later = setup({ loadProjects: async () => ({ modrinth: { sodium: 'sodium' }, curseforge: {} }) });
  expect(await later.list()).toMatchObject([{ modId: 'sodium' }]);
});

describe('POST /api/v1/admin/requests/:id/status', () => {
  it('lets admins hide a request, which then takes no votes or new wishes', async () => {
    const { wish, list, send } = setup();
    const [admin, reviewer, user] = [await createUser(db, 'admin'), await createUser(db, 'reviewer'), await createUser(db)];
    await wish(user);
    const id = (await list())[0]!.id;
    const path = `/api/v1/admin/requests/${id}/status`;
    expect((await send('POST', path, reviewer, { status: 'hidden' })).status).toBe(403);
    expect((await send('POST', path, admin, { status: 'gone' })).status).toBe(400);
    expect((await send('POST', path, admin, { status: 'hidden' })).status).toBe(200);
    expect(await list()).toEqual([]);
    const all = await readJson<{ requests: unknown[] }>(await send('GET', '/api/v1/admin/requests', admin));
    expect(all.data.requests).toMatchObject([{ id, name: 'Sodium', votes: 1, status: 'hidden' }]);
    expect(await codeOf(await wish(admin))).toEqual([409, 'request_hidden']);
    expect(await codeOf(await send('PUT', `/api/v1/requests/${id}/vote`, admin))).toEqual([404, 'request_not_found']);
    await send('POST', path, admin, { status: 'open' });
    expect(await list()).toMatchObject([{ votes: 1 }]);
    expect((await send('POST', '/api/v1/admin/requests/999/status', admin, { status: 'hidden' })).status).toBe(404);
  });
});
