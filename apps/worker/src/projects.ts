import { z } from 'zod';
import type { ParsedProject, ProjectIndex } from '@mlf/core/request';
import type { FetchLike } from './appEnv';
import type { Env } from './env';
import { MOJANG_USER_AGENT } from './mojang/client';

const slugMap = z.record(z.string(), z.string());
const indexSchema = z.object({ modrinth: slugMap, curseforge: slugMap });
const EMPTY: ProjectIndex = { modrinth: {}, curseforge: {} };

/** 從靜態資產讀取已收錄模組的平台 slug；讀不到時視為都沒收錄，許願仍可使用 */
export async function loadProjectsFromAssets(env: Env): Promise<ProjectIndex> {
  const res = await env.ASSETS.fetch(new Request('https://assets.local/api/v1/projects.json'));
  const parsed = indexSchema.safeParse(res.ok ? await res.json().catch(() => null) : null);
  if (!parsed.success) console.error('projects.json unavailable', res.status);
  return parsed.success ? parsed.data : EMPTY;
}

const MODRINTH_TIMEOUT_MS = 5000;
const NAME_MAX = 100;
const projectSchema = z.object({
  slug: z.string().min(1).max(64).transform((v) => v.toLowerCase()),
  title: z.string().trim().min(1).transform((v) => v.slice(0, NAME_MAX)),
  project_type: z.string(),
});

export type ProjectLookup =
  | { readonly kind: 'found'; readonly slug: string; readonly name: string }
  | { readonly kind: 'not_found' }
  | { readonly kind: 'failed'; readonly status: number };

/** 查 Modrinth 上的正式名稱與 slug；只送出網址上的代稱，不帶任何使用者資料 */
async function lookupModrinth(fetchImpl: FetchLike, apiBase: string, idOrSlug: string): Promise<ProjectLookup> {
  let res: Response;
  try {
    res = await fetchImpl(`${apiBase.replace(/\/+$/, '')}/v2/project/${encodeURIComponent(idOrSlug)}`, {
      headers: { Accept: 'application/json', 'User-Agent': MOJANG_USER_AGENT },
      signal: AbortSignal.timeout(MODRINTH_TIMEOUT_MS),
    });
  } catch {
    return { kind: 'failed', status: 0 };
  }
  if (res.status === 404) return { kind: 'not_found' };
  const parsed = projectSchema.safeParse(res.ok ? await res.json().catch(() => null) : null);
  if (!parsed.success) return { kind: 'failed', status: res.status };
  return parsed.data.project_type === 'mod' ? { kind: 'found', slug: parsed.data.slug, name: parsed.data.title } : { kind: 'not_found' };
}

/** CurseForge 的 API 需要金鑰，正式站沒有設定，所以直接以網址上的 slug 當名稱 */
export async function lookupProject(fetchImpl: FetchLike, apiBase: string, { platform, slug, original }: ParsedProject): Promise<ProjectLookup> {
  return platform === 'modrinth' ? lookupModrinth(fetchImpl, apiBase, original) : { kind: 'found', slug, name: slug };
}
