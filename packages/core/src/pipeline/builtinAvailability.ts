import type { BuiltinVersion, BuiltinVersionLike } from '../catalog/builtinVersions';
import { LOADERS } from '../catalog/schema';
import { PACK_FORMATS } from '../export/packFormats';
import { isPrerelease, type Loader, type PlatformBuild } from './build';

/** 載入器第一個支援的 MC 版本：記錄或組合版本時要排除當時還不存在的載入器 */
const LOADER_SINCE: Partial<Readonly<Record<Loader, string>>> = { neoforge: '1.20.1', quilt: '1.18.2' };
const packFormatOf = (mc: string): number => PACK_FORMATS.find((f) => f.mcVersion === mc)?.packFormat ?? 0;

export function loaderExisted(mcVersion: string, loader: Loader): boolean {
  const since = LOADER_SINCE[loader];
  return since === undefined || packFormatOf(mcVersion) >= packFormatOf(since);
}

/** 可以代替該載入器執行的 jar：Quilt 可載入 Fabric 模組，1.20.1 的 NeoForge 可載入 Forge 模組 */
function runnableLoaders(mcVersion: string, loader: Loader): readonly Loader[] {
  if (loader === 'quilt') return ['quilt', 'fabric'];
  if (loader === 'neoforge' && mcVersion === '1.20.1') return ['neoforge', 'forge'];
  return [loader];
}

export const buildsAt = (builds: readonly PlatformBuild[], mcVersion: string): PlatformBuild[] => builds.filter((b) => b.mcVersions.includes(mcVersion));

/** 平台上這個 MC 版本有建置的載入器（依 LOADERS 順序，排除當時還不存在的載入器）；releaseOnly 時只看正式版 */
export function buildLoadersAt(builds: readonly PlatformBuild[], mcVersion: string, options: { readonly releaseOnly?: boolean } = {}): Loader[] {
  const atVersion = buildsAt(builds, mcVersion).filter((b) => !options.releaseOnly || !isPrerelease(b));
  return LOADERS.filter((l) => loaderExisted(mcVersion, l) && atVersion.some((b) => b.loaders.includes(l)));
}

/**
 * 這個組合在平台上是否有可執行的 jar。該 MC 版本完全沒有建置時（舊檔案可能沒列出）視為有，沿用原本的記錄。
 */
export function offered(builds: readonly PlatformBuild[], mcVersion: string, loader: Loader): boolean {
  const atVersion = buildsAt(builds, mcVersion);
  if (atVersion.length === 0) return true;
  const runnable = runnableLoaders(mcVersion, loader);
  return atVersion.some((b) => b.loaders.some((l) => runnable.includes(l)));
}

interface Pair {
  readonly mcVersion: string;
  readonly loader: Loader;
}

/**
 * 依平台建置篩選記錄的版本：每個 MC 版本只留下有 jar 的載入器，並排除當時還不存在的載入器。
 * keep（上次檢查的組合）一定保留；篩選後沒有任何載入器的 MC 版本會被移除。不修改輸入。
 */
export function keepOfferedVersions(versions: readonly BuiltinVersionLike[], builds: readonly PlatformBuild[], keep?: Pair): BuiltinVersion[] {
  const isKept = (mcVersion: string, loader: Loader): boolean => keep !== undefined && keep.mcVersion === mcVersion && keep.loader === loader;
  return versions
    .map((v) => ({
      mcVersion: v.mcVersion,
      loaders: v.loaders.filter((l) => isKept(v.mcVersion, l) || (loaderExisted(v.mcVersion, l) && offered(builds, v.mcVersion, l))),
    }))
    .filter((v) => v.loaders.length > 0);
}
