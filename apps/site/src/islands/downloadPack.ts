import { z } from 'zod';
import type { GuideFiles, ModProject } from '@mlf/core';
import { catalogModSchema, catalogToProject, type CatalogMod, keysNotNeededFor } from '@mlf/core/catalog';
import { exportProjects, type ExportResult } from '@mlf/core/export';
import { DATA_TIMEOUT_MS, modApiUrl } from '../lib/config';
import type { ModRevisions } from '../lib/revision';
export { saveBlob } from '../lib/saveBlob';

export interface GuidePayload {
  readonly files: GuideFiles;
  readonly zh_tw: Readonly<Record<string, string>>;
}

export interface ModPayload {
  readonly meta: CatalogMod;
  readonly en_us: Readonly<Record<string, string>>;
  readonly zh_tw: Readonly<Record<string, string>>;
  readonly guide?: GuidePayload;
  /** 譯文指紋；快取到舊版 API 時沒有 */
  readonly revisions?: ModRevisions;
}

type FetchLike = (url: string, init?: RequestInit) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>;

/** 手冊資料的合理上限（只擋明顯異常的回應，正常手冊遠低於此） */
const MAX_GUIDE_FILES = 5000;
const MAX_GUIDE_FILE_CHARS = 2_000_000;
const MAX_GUIDE_STRINGS = 200_000;

const guidePayloadSchema = z
  .object({
    files: z.record(z.string(), z.string().max(MAX_GUIDE_FILE_CHARS))
      .refine((r) => Object.keys(r).length <= MAX_GUIDE_FILES),
    zh_tw: z.record(z.string(), z.string())
      .refine((r) => Object.keys(r).length <= MAX_GUIDE_STRINGS),
  })
  .optional();

function isStringRecord(value: unknown): value is Record<string, string> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.values(value).every((v) => typeof v === 'string');
}

/** 取得單一模組資料；404 回傳 null（模組已下架），其他錯誤丟出 */
export async function fetchModData(modId: string, fetchImpl: FetchLike = fetch): Promise<ModPayload | null> {
  const res = await fetchImpl(modApiUrl(modId), { signal: AbortSignal.timeout(DATA_TIMEOUT_MS) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${modId}`);
  const body = (await res.json()) as Record<string, unknown>;
  if (!isStringRecord(body.en_us) || !isStringRecord(body.zh_tw)) throw new Error(`Invalid payload for ${modId}`);
  const guide = guidePayloadSchema.safeParse(body.guide);
  if (!guide.success) throw new Error(`Invalid guide payload for ${modId}`);
  return {
    meta: catalogModSchema.parse(body.meta),
    en_us: body.en_us,
    zh_tw: body.zh_tw,
    ...(guide.data ? { guide: guide.data } : {}),
    ...(isStringRecord(body.revisions) ? { revisions: body.revisions } : {}),
  };
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function packFileName(modIds: readonly string[], mcVersion: string): string {
  const [only] = modIds;
  return modIds.length === 1 && only ? `${only}-zh_tw-${mcVersion}.zip` : `ModLangForge-zh_tw-${mcVersion}.zip`;
}

/**
 * 站上模組資料（含手冊）→ 某個 Minecraft 版本的 ModProject，供單一模組、合併資源包與整合包下載共用。
 * 這個 MC 版本用不到、或模組內建繁中已涵蓋的 key 不放進資源包，遊戲才會使用模組內建的譯文。
 */
export function payloadToProject(p: ModPayload, mcVersion: string): ModProject {
  const skip = keysNotNeededFor(p.meta, mcVersion);
  const en = skip.size === 0 ? p.en_us : Object.fromEntries(Object.entries(p.en_us).filter(([k]) => !skip.has(k)));
  return catalogToProject(p.meta, en, p.zh_tw, p.guide ? { files: p.guide.files, zh: p.guide.zh_tw } : undefined);
}

/** 在瀏覽器內把一或多個模組（含手冊）打包成單一資源包；未翻譯的 key 不寫入，寫入英文會蓋掉模組內建的中文，不寫則由遊戲退回模組自己的文字 */
export async function buildPack(payloads: readonly ModPayload[], mcVersion: string): Promise<ExportResult> {
  const projects = payloads.map((p) => payloadToProject(p, mcVersion));
  const result = await exportProjects(projects, {
    kind: 'merged-pack',
    untranslated: 'skip',
    mcVersion,
    description: `ModLangForge 繁中翻譯 · ${today()}`,
  });
  return { ...result, fileName: packFileName(payloads.map((p) => p.meta.modId), mcVersion) };
}

