import { z } from 'zod';
import { PACK_FORMATS } from '../export/packFormats';
import { knownMcVersion, LOADERS } from './schema';

type Loader = (typeof LOADERS)[number];

/** 內建條目的一個 MC 版本，以及這個版本實際有 jar 的載入器 */
export const builtinVersionSchema = z
  .object({
    mcVersion: knownMcVersion,
    loaders: z.array(z.enum(LOADERS)).min(1),
  })
  .strict();

export type BuiltinVersion = z.infer<typeof builtinVersionSchema>;
/** 輔助函式接受的唯讀形狀（例如 ModSummary.versions） */
export interface BuiltinVersionLike {
  readonly mcVersion: string;
  readonly loaders: readonly Loader[];
}

const MC_ORDER: readonly string[] = PACK_FORMATS.map((f) => f.mcVersion);
const mcRank = (mc: string): number => MC_ORDER.indexOf(mc);
const loaderRank = (loader: Loader): number => LOADERS.indexOf(loader);

/** 由新到舊的 MC 版本清單（給需要單純清單的地方，例如列表與 API） */
export function builtinMcVersions(versions: readonly BuiltinVersionLike[]): string[] {
  return versions.map((v) => v.mcVersion);
}

/** 任一版本有的載入器，依 LOADERS 順序 */
export function builtinLoaders(versions: readonly BuiltinVersionLike[]): Loader[] {
  return LOADERS.filter((l) => versions.some((v) => v.loaders.includes(l)));
}

/** 每一組 MC 版本＋載入器 */
export function builtinCombos(versions: readonly BuiltinVersionLike[]): { readonly mcVersion: string; readonly loader: Loader }[] {
  return versions.flatMap((v) => v.loaders.map((loader) => ({ mcVersion: v.mcVersion, loader })));
}

/** 這個 MC 版本＋載入器是否有內建繁中的 jar */
export function builtinSupports(versions: readonly BuiltinVersionLike[], mcVersion: string, loader: string): boolean {
  return versions.some((v) => v.mcVersion === mcVersion && (v.loaders as readonly string[]).includes(loader));
}

/** 合併版本清單並排序（MC 由新到舊、載入器依 LOADERS）；不修改輸入，沒有載入器的版本會被略過 */
export function mergeBuiltinVersions(base: readonly BuiltinVersionLike[], additions: readonly BuiltinVersionLike[]): BuiltinVersion[] {
  const byMc = new Map<string, ReadonlySet<Loader>>();
  for (const v of [...base, ...additions]) byMc.set(v.mcVersion, new Set([...(byMc.get(v.mcVersion) ?? []), ...v.loaders]));
  return [...byMc.entries()]
    .filter(([, loaders]) => loaders.size > 0)
    .sort(([a], [b]) => mcRank(a) - mcRank(b))
    .map(([mcVersion, loaders]) => ({ mcVersion, loaders: LOADERS.filter((l) => loaders.has(l)) }));
}

const isAscending = (ranks: readonly number[]): boolean => ranks.every((r, i) => i === 0 || r > (ranks[i - 1] ?? -1));

function duplicateMcVersions(versions: readonly BuiltinVersionLike[]): string[] {
  const seen = builtinMcVersions(versions);
  return [...new Set(seen.filter((mc, i) => seen.indexOf(mc) !== i))];
}

/** 檢查版本與載入器的順序與重複；回傳錯誤訊息（空陣列表示沒問題） */
export function builtinVersionIssues(versions: readonly BuiltinVersionLike[]): string[] {
  const duplicates = duplicateMcVersions(versions).map((mc) => `versions 的 Minecraft 版本 ${mc} 重複`);
  const unordered = duplicates.length === 0 && !isAscending(versions.map((v) => mcRank(v.mcVersion)))
    ? ['versions 須依 Minecraft 版本由新到舊排列']
    : [];
  const loaderOrder = versions
    .filter((v) => !isAscending(v.loaders.map(loaderRank)))
    .map((v) => `${v.mcVersion} 的 loaders 須依 ${LOADERS.join('、')} 的順序排列且不可重複`);
  return [...duplicates, ...unordered, ...loaderOrder];
}
