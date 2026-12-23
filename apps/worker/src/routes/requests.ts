import type { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { coveredBy, parseProjectUrl, REQUEST_LIMITS, REQUEST_STATUSES, type ParsedProject, type ProjectRef } from '@mlf/core/request';
import { ipSubject, userSubject } from '@mlf/core/review';
import type { AppDeps } from '../app';
import type { AppEnv, Ctx } from '../appEnv';
import { requireWrite } from '../auth/csrf';
import { requireLogin, requirePermission } from '../auth/guard';
import { envGuard } from '../env';
import { fail, idParam, invalidBody, methodNotAllowed, ok, parseJson } from '../http';
import { clientIp, hashIp } from '../ipHash';
import { lookupProject } from '../projects';

const HOUR_MS = 60 * 60 * 1000;
const createBody = z.object({ url: z.string().max(REQUEST_LIMITS.maxUrl) });
const statusBody = z.object({ status: z.enum(REQUEST_STATUSES) });
const limitBody = bodyLimit({ maxSize: 4 * 1024, onError: (c) => fail(c, 413, 'too_large', '送出的資料太大。') });

function userId(c: Ctx): number {
  const user = c.get('user');
  if (!user) throw new Error('requireLogin must run before request handlers');
  return user.id;
}

/** 封鎖與頻率限制；通過時回傳 null。rate 的主體加上前綴，與建議的額度分開計算 */
async function guardWrite(c: Ctx, deps: AppDeps, action: 'request' | 'vote', limit: number): Promise<Response | null> {
  const repos = c.get('repos');
  const user = userSubject(userId(c));
  const ip = ipSubject(await hashIp(c.env.IP_HASH_SALT, clientIp(c.req.raw)));
  if (await repos.blocks.isBlocked([ip, user])) return fail(c, 403, 'blocked', '此來源已被停止投稿。');
  const allowed = await repos.suggestions.tryConsumeRate(`${action}:${user}`, deps.now(), limit, HOUR_MS);
  return allowed ? null : fail(c, 429, 'rate_limited', '操作太頻繁了，請稍後再試。');
}

const hidden = (c: Ctx): Response => fail(c, 409, 'request_hidden', '這個模組目前不接受許願。');

/** 找出要許願的模組：已有人許過就不必再向平台查詢 */
async function resolveProject(c: Ctx, deps: AppDeps, ref: ParsedProject): Promise<Response | (ProjectRef & { readonly name: string })> {
  if (await c.get('repos').requests.find(ref)) return { platform: ref.platform, slug: ref.slug, name: ref.slug };
  const found = await lookupProject(deps.fetch, c.env.MODRINTH_API_BASE, ref);
  if (found.kind === 'found') return { platform: ref.platform, slug: found.slug, name: found.name };
  if (found.kind === 'not_found') return fail(c, 404, 'project_not_found', '在 Modrinth 找不到這個模組，請確認網址。');
  console.error('modrinth lookup failed', found.status);
  return fail(c, 502, 'modrinth_failed', '暫時無法連線到 Modrinth，請稍後再試。');
}

async function handleCreate(c: Ctx, deps: AppDeps): Promise<Response> {
  const body = await parseJson(c, createBody);
  if (body instanceof Response) return body;
  const ref = parseProjectUrl(body.url);
  if (!ref) return fail(c, 400, 'invalid_url', '請貼上 Modrinth 或 CurseForge 的模組頁網址。');
  const denied = await guardWrite(c, deps, 'request', REQUEST_LIMITS.createPerHour);
  if (denied) return denied;

  const index = await deps.loadProjects(c.env);
  const known = coveredBy(index, ref);
  if (known !== null) return ok(c, { kind: 'covered', modId: known });
  const project = await resolveProject(c, deps, ref);
  if (project instanceof Response) return project;
  // Modrinth 的網址也能用專案 ID，換成正式 slug 後再比對一次
  const canonical = coveredBy(index, project);
  if (canonical !== null) return ok(c, { kind: 'covered', modId: canonical });

  const stored = await c.get('repos').requests.createWithVote({ ...project, userId: userId(c), now: deps.now().toISOString() });
  return stored.status === 'hidden' ? hidden(c) : ok(c, { kind: 'requested', id: stored.id }, 201);
}

async function handleList(c: Ctx, deps: AppDeps): Promise<Response> {
  const [requests, index] = await Promise.all([
    c.get('repos').requests.list(c.get('user')?.id ?? null, REQUEST_LIMITS.listSize),
    deps.loadProjects(c.env),
  ]);
  // modId 有值代表許願後已經收錄
  return ok(c, { requests: requests.map((r) => ({ ...r, modId: coveredBy(index, r) })) });
}

async function handleVote(c: Ctx, deps: AppDeps, on: boolean): Promise<Response> {
  const id = idParam.safeParse(c.req.param('id'));
  if (!id.success) return invalidBody(c);
  const denied = await guardWrite(c, deps, 'vote', REQUEST_LIMITS.votesPerHour);
  if (denied) return denied;
  const { requests } = c.get('repos');
  const found = on ? await requests.vote(id.data, userId(c), deps.now().toISOString()) : await requests.unvote(id.data, userId(c));
  return found ? ok(c, { voted: on }) : fail(c, 404, 'request_not_found', '找不到這個許願。');
}

async function handleStatus(c: Ctx): Promise<Response> {
  const id = idParam.safeParse(c.req.param('id'));
  const body = await parseJson(c, statusBody);
  if (body instanceof Response) return body;
  if (!id.success) return invalidBody(c);
  const found = await c.get('repos').requests.setStatus(id.data, body.status);
  return found ? ok(c, { status: body.status }) : fail(c, 404, 'request_not_found', '找不到這個許願。');
}

export function registerRequestRoutes(app: Hono<AppEnv>, deps: AppDeps): void {
  app.get('/api/v1/requests', (c) => handleList(c, deps));
  app.post('/api/v1/requests', requireWrite, requireLogin, envGuard('modrinth'), limitBody, (c) => handleCreate(c, deps));
  app.all('/api/v1/requests', methodNotAllowed(['GET', 'POST']));
  app.put('/api/v1/requests/:id/vote', requireWrite, requireLogin, (c) => handleVote(c, deps, true));
  app.delete('/api/v1/requests/:id/vote', requireWrite, requireLogin, (c) => handleVote(c, deps, false));
  app.all('/api/v1/requests/:id/vote', methodNotAllowed(['PUT', 'DELETE']));
  app.get('/api/v1/admin/requests', requirePermission('manage'), async (c) =>
    ok(c, { requests: await c.get('repos').requests.listAll(REQUEST_LIMITS.adminListSize) }));
  app.post('/api/v1/admin/requests/:id/status', requireWrite, requirePermission('manage'), limitBody, (c) => handleStatus(c));
}
