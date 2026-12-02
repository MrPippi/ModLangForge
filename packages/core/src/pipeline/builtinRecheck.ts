import type { BuiltinMod } from '../catalog/builtinSchema';
import { builtinCombos, type BuiltinVersion, mergeBuiltinVersions } from '../catalog/builtinVersions';
import { LOADERS } from '../catalog/schema';
import { PACK_FORMATS } from '../export/packFormats';
import type { DetectedMod } from '../types';
import { isPrerelease, loaderPreference, pickBuildFor, type PlatformBuild } from './build';
import { buildLoadersAt, loaderExisted, offered } from './builtinAvailability';
import { MACHINE_SOURCE_NAME } from './modrinth';
import { dropShadowedQuiltRows } from './quiltRows';
import { sourceOf, uncoveredKeys } from './select';
import { type Loader, TRACKED_MC_VERSIONS } from './trackPlan';

export interface BuiltinTarget {
  readonly mcVersion: string;
  readonly loader: Loader;
  readonly build: PlatformBuild;
}

/** 同一 MC 版本時，目標必須比上次檢查的建置晚發佈；找不到上次的建置時無法比較，不重新檢查 */
function newerThanChecked(entry: BuiltinMod, builds: readonly PlatformBuild[], target: BuiltinTarget): boolean {
  const c = entry.checkedVersion;
  if (target.mcVersion !== c.mcVersion) return true;
  const checked = builds.find((b) => b.modVersion === c.modVersion && b.mcVersions.includes(c.mcVersion));
  return checked !== undefined && target.build.publishedAt > checked.publishedAt;
}

/**
 * 要重新檢查的建置：最新 MC 版本、最優先載入器的最新正式版。
 * 只看不比上次檢查更舊的 MC 版本；同一 MC 版本時要比上次檢查的建置新。沒有符合的建置時回傳 null。
 */
export function builtinRecheckTarget(entry: BuiltinMod, builds: readonly PlatformBuild[]): BuiltinTarget | null {
  const checkedRank = TRACKED_MC_VERSIONS.indexOf(entry.checkedVersion.mcVersion);
  const candidates = checkedRank < 0 ? TRACKED_MC_VERSIONS : TRACKED_MC_VERSIONS.slice(0, checkedRank + 1);
  for (const mcVersion of candidates) {
    for (const loader of loaderPreference(mcVersion)) {
      const build = pickBuildFor(builds, mcVersion, loader);
      if (!build || isPrerelease(build)) continue;
      const target = { mcVersion, loader, build };
      return newerThanChecked(entry, builds, target) ? target : null;
    }
  }
  return null;
}

export type BuiltinRecheck =
  /** 內建繁中仍然完整：更新檢查版本 */
  | { readonly kind: 'complete'; readonly entry: BuiltinMod }
  /** 內建繁中不完整：改為一般模組，只收錄內建缺少的 key */
  | { readonly kind: 'incomplete'; readonly meta: Record<string, unknown>; readonly en: Readonly<Record<string, string>>; readonly builtinPercent?: number };

const byPackFormat = (versions: Iterable<string>): string[] => {
  const set = new Set(versions);
  return PACK_FORMATS.map((f) => f.mcVersion).filter((v) => set.has(v));
};

/** 上次檢查與新建置之間、平台上有正式版的 MC 版本（不含兩端），各自只記有正式版的載入器 */
function versionsBetween(entry: BuiltinMod, target: BuiltinTarget, builds: readonly PlatformBuild[]): BuiltinVersion[] {
  const from = TRACKED_MC_VERSIONS.indexOf(target.mcVersion);
  const to = TRACKED_MC_VERSIONS.indexOf(entry.checkedVersion.mcVersion);
  if (from < 0 || to <= from + 1) return [];
  return TRACKED_MC_VERSIONS.slice(from + 1, to)
    .map((mcVersion) => ({ mcVersion, loaders: buildLoadersAt(builds, mcVersion, { releaseOnly: true }) }))
    .filter((v) => v.loaders.length > 0);
}

/** 新建置所在的 MC 版本：檢查的載入器，加上平台上這個版本也有正式版的其他載入器（與中間版本的規則一致） */
function targetVersion(target: BuiltinTarget, builds: readonly PlatformBuild[]): BuiltinVersion {
  return { mcVersion: target.mcVersion, loaders: [target.loader, ...buildLoadersAt(builds, target.mcVersion, { releaseOnly: true })] };
}

/**
 * 原本內建條目涵蓋的版本：這些版本的內建繁中已確認完整，資源包不放任何 key（missingKeys 列出全部），
 * 之後追蹤到這些組合的新版本時，再依 jar 的內建繁中重新計算。
 * 新建置所在 MC 版本的其他載入器多半是同一版、同樣缺這些 key，先當成需要翻譯，等追蹤到實際的 jar 再修正。
 */
function builtinHistoryRows(entry: BuiltinMod, target: BuiltinTarget, keys: readonly string[], builds: readonly PlatformBuild[]) {
  const c = entry.checkedVersion;
  const isChecked = (mcVersion: string, loader: Loader): boolean => mcVersion === c.mcVersion && loader === c.loader;
  return builtinCombos(entry.versions)
    .filter(({ mcVersion, loader }) => loaderExisted(mcVersion, loader) && !(mcVersion === target.mcVersion && loader === target.loader))
    .filter(({ mcVersion, loader }) => isChecked(mcVersion, loader) || offered(builds, mcVersion, loader))
    .map(({ mcVersion, loader }) => ({
      ...(isChecked(mcVersion, loader) ? { modVersion: c.modVersion } : {}),
      mcVersion,
      loader,
      missingKeys: mcVersion === target.mcVersion ? [] : [...keys],
    }));
}

/**
 * 依新建置的內建繁中判斷內建條目要更新檢查版本，還是改為一般模組。
 * builds 是平台上的全部建置：用來排除平台上沒有的組合，並補上上次檢查之後才有建置的 MC 版本。
 */
export function recheckBuiltin(
  entry: BuiltinMod,
  target: BuiltinTarget,
  detected: DetectedMod,
  today: string,
  builds: readonly PlatformBuild[],
): BuiltinRecheck {
  const { keys, builtinPercent } = uncoveredKeys(detected);
  const source = { modVersion: target.build.modVersion, mcVersion: target.mcVersion, loader: target.loader };
  if (builtinPercent !== undefined && keys.length === 0) {
    return {
      kind: 'complete',
      entry: {
        ...entry,
        // 上次檢查與這次之間的 MC 版本沒有逐一下載檢查；前後兩個版本的內建繁中都完整，視為同樣完整
        versions: mergeBuiltinVersions(entry.versions, [...versionsBetween(entry, target, builds), targetVersion(target, builds)]),
        checkedVersion: source,
        updatedAt: today,
      },
    };
  }
  const sourceVersions = dropShadowedQuiltRows([...builtinHistoryRows(entry, target, keys, builds), { ...source, missingKeys: [] }]);
  const meta = {
    modId: entry.modId,
    name: entry.name,
    aliases: entry.aliases,
    summary: entry.summary,
    authors: entry.authors,
    links: entry.links,
    // 新建置放最後，頁面才會把它當成這個 MC 版本＋載入器的最新版
    sourceVersions,
    mcVersions: byPackFormat(sourceVersions.map((r) => r.mcVersion)),
    loaders: LOADERS.filter((l) => sourceVersions.some((r) => r.loader === l)),
    format: 'json',
    translation: {
      status: 'machine',
      license: 'CC-BY-SA-4.0',
      source: { name: MACHINE_SOURCE_NAME, url: null },
      contributors: [],
      ...(builtinPercent !== undefined ? { builtinPercent } : {}),
    },
    updatedAt: today,
  };
  return { kind: 'incomplete', meta, en: sourceOf(detected, keys), ...(builtinPercent !== undefined ? { builtinPercent } : {}) };
}
