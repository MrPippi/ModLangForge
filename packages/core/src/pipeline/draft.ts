import type { BuiltinMod } from '../catalog/builtinSchema';
import { mergeBuiltinVersions } from '../catalog/builtinVersions';
import { LOADERS } from '../catalog/schema';
import { PACK_FORMATS } from '../export/packFormats';
import type { SourceRef } from './addSourceVersion';
import type { PlatformBuild } from './build';
import { keepOfferedVersions } from './builtinAvailability';
import { JSON_LANG_MIN_PACK_FORMAT, MACHINE_SOURCE_NAME, type ModrinthHit, SUMMARY_PLACEHOLDER } from './modrinth';

/** 草稿與內建條目共用的、平台中立的專案資訊；mcVersions／loaders 尚未篩選，由 buildDraftMeta 依本站支援的清單整理 */
export interface DraftProject {
  readonly name: string;
  readonly slug: string;
  readonly authors: readonly string[];
  readonly links: { readonly modrinth?: string; readonly curseforge?: string };
  readonly mcVersions: readonly string[];
  readonly loaders: readonly string[];
}

/** Modrinth 搜尋結果轉成草稿輸入；已確定相符的 CurseForge 連結接在 Modrinth 之後；authors 有給時取代搜尋結果的單一作者 */
export function draftFromModrinthHit(hit: ModrinthHit, curseforgeUrl?: string, authors?: readonly string[]): DraftProject {
  return {
    name: hit.title,
    slug: hit.slug,
    authors: authors ?? [hit.author],
    links: { modrinth: `https://modrinth.com/mod/${hit.slug}`, ...(curseforgeUrl !== undefined ? { curseforge: curseforgeUrl } : {}) },
    mcVersions: hit.versions,
    loaders: hit.categories,
  };
}

interface DraftInput {
  readonly project: DraftProject;
  readonly modId: string;
  readonly source: SourceRef;
  readonly builtinPercent?: number;
  readonly today: string;
  /** 平台上的全部建置；內建條目用來排除沒有 jar 的 MC 版本＋載入器組合，沒有時每個版本沿用專案的全部載入器 */
  readonly builds?: readonly PlatformBuild[];
}

/** 草稿與內建條目共用的欄位 */
function sharedMeta({ project, modId, today }: Pick<DraftInput, 'project' | 'modId' | 'today'>) {
  return {
    modId,
    name: project.name,
    aliases: project.slug !== modId ? [project.slug] : [],
    summary: SUMMARY_PLACEHOLDER,
    authors: [...project.authors],
    links: { ...project.links },
    mcVersions: PACK_FORMATS
      .filter((f) => f.packFormat >= JSON_LANG_MIN_PACK_FORMAT && project.mcVersions.includes(f.mcVersion))
      .map((f) => f.mcVersion),
    loaders: LOADERS.filter((l) => project.loaders.includes(l)),
    updatedAt: today,
  };
}

/** 產生機器翻譯用的 mod.json 草稿；summary 為佔位文字，需人工補上 */
export function buildDraftMeta({ project, modId, source, builtinPercent, today }: DraftInput): Record<string, unknown> {
  const { mcVersions, loaders, updatedAt, ...head } = sharedMeta({ project, modId, today });
  return {
    ...head,
    sourceVersions: [{ ...source, missingKeys: [] }],
    mcVersions,
    loaders,
    format: 'json',
    translation: {
      status: 'machine',
      license: 'CC-BY-SA-4.0',
      source: { name: MACHINE_SOURCE_NAME, url: null },
      contributors: [],
      ...(builtinPercent !== undefined ? { builtinPercent } : {}),
    },
    updatedAt,
  };
}

/** 產生內建繁中條目（data/builtin-mods）；summary 為佔位文字，需人工補上。checkedVersion 為實際檢查的 jar 版本 */
export function buildBuiltinMeta({ project, modId, source, today, builds }: Omit<DraftInput, 'builtinPercent'>): BuiltinMod {
  const { modVersion, ...rest } = source;
  if (modVersion === undefined) throw new Error(`${modId}：內建條目需要來源版本號`);
  const { mcVersions, loaders, updatedAt, ...head } = sharedMeta({ project, modId, today });
  const recorded = mcVersions.map((mcVersion) => ({ mcVersion, loaders }));
  const offered = builds === undefined ? recorded : keepOfferedVersions(recorded, builds, rest);
  const versions = mergeBuiltinVersions(offered, [{ mcVersion: rest.mcVersion, loaders: [rest.loader] }]);
  return { ...head, versions, checkedVersion: { ...rest, modVersion }, updatedAt };
}
