import { z } from 'zod';
import type { RequestPlatform } from '@mlf/core/request';
import { API_TIMEOUT_MS } from '../lib/config';
import type { PackMod } from './readPackFile';

export const PROJECTS_URL = '/api/v1/projects.json';

const idMap = z.record(z.string(), z.string());
const projectsSchema = z.object({ curseforge: idMap, modrinthIds: idMap, curseforgeIds: idMap });

/** 整合包清單上的識別碼 → 本站 modId：Modrinth 用專案 ID，CurseForge 用 slug */
export interface SiteProjects extends Readonly<Record<RequestPlatform, ReadonlyMap<string, string>>> {
  /** CurseForge 專案編號 → modId */
  readonly curseforgeIds: ReadonlyMap<string, string>;
}

export async function fetchSiteProjects(fetchImpl: typeof fetch = fetch): Promise<SiteProjects> {
  const res = await fetchImpl(PROJECTS_URL, { signal: AbortSignal.timeout(API_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`projects.json HTTP ${res.status}`);
  const { curseforge, modrinthIds, curseforgeIds } = projectsSchema.parse(await res.json());
  return { modrinth: new Map(Object.entries(modrinthIds)), curseforge: new Map(Object.entries(curseforge)), curseforgeIds: new Map(Object.entries(curseforgeIds)) };
}

/** 對照本站的 modId；沒收錄時為 undefined */
export function siteModId({ platform, key }: PackMod, projects: SiteProjects): string | undefined {
  return platform === null || key === null ? undefined : projects[platform].get(key);
}

export function packModUrl({ platform, key }: PackMod): string | null {
  if (platform === null || key === null) return null;
  return platform === 'modrinth' ? `https://modrinth.com/mod/${key}` : `https://www.curseforge.com/minecraft/mc-mods/${key}`;
}
