import type { CatalogMod, SourceVersion } from '../catalog/schema';
import { withSourceVersions } from './addSourceVersion';
import type { Loader } from './trackPlan';

export interface Combo {
  readonly mcVersion: string;
  readonly loader: Loader;
}

const at = (combo: Combo) => (row: SourceVersion): boolean => row.mcVersion === combo.mcVersion && row.loader === combo.loader;

function withUnreadRow(rows: readonly SourceVersion[], combo: Combo): readonly SourceVersion[] {
  // 這個 MC 版本完全沒有列時，資源包本來就會放入全部 key
  if (!rows.some((r) => r.mcVersion === combo.mcVersion)) return rows;
  const own = rows.filter(at(combo));
  if (own.some((r) => r.modVersion !== undefined)) return rows;
  if (own.length === 0) return [...rows, { mcVersion: combo.mcVersion, loader: combo.loader, missingKeys: [] }];
  return own.every((r) => r.missingKeys.length === 0) ? rows : rows.map((r) => (at(combo)(r) ? { ...r, missingKeys: [] } : r));
}

/**
 * 平台上有、但還沒讀到 jar 的組合（下載失敗、格式碼衝突、作者不開放下載或超過本次上限）：先當成需要全部 key。
 * 資源包只看同一 MC 版本已記錄的列，少了其中一個載入器就會漏掉只有它需要的譯文。
 * 這種列沒有版本號，之後每次追蹤都會再試著換成實際 jar 的結果。不需要變更時回傳 null；譯文沒有變動，所以不改更新日期。
 */
export function withUnreadRows(meta: CatalogMod, combos: readonly Combo[]): CatalogMod | null {
  const rows = combos.reduce<readonly SourceVersion[]>(withUnreadRow, meta.sourceVersions);
  return rows === meta.sourceVersions ? null : withSourceVersions(meta, rows, meta.updatedAt);
}
