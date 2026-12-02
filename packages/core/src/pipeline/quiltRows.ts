import type { SourceVersion } from '../catalog/schema';

const comboKey = (r: SourceVersion): string => r.mcVersion;

/**
 * Quilt 可載入 Fabric 模組，追蹤時有 Fabric 版就不另外追 Quilt（見 trackPlan）。
 * 沒有記錄版本號的 Quilt 舊列（來自內建條目或舊資料）因此永遠不會更新，只會不斷累積缺少的 key。
 * 同一 MC 版本有 Fabric 列、且 Fabric 列涵蓋 Quilt 列所有 key 時，刪掉這種 Quilt 列；刪除不會讓任何 key 失去來源。
 */
export function dropShadowedQuiltRows(rows: readonly SourceVersion[]): readonly SourceVersion[] {
  const fabricMissing = new Map<string, ReadonlySet<string>[]>();
  for (const r of rows) {
    if (r.loader === 'fabric') fabricMissing.set(comboKey(r), [...(fabricMissing.get(comboKey(r)) ?? []), new Set(r.missingKeys)]);
  }
  const shadowed = (r: SourceVersion): boolean => {
    if (r.loader !== 'quilt' || r.modVersion !== undefined) return false;
    const quiltMissing = new Set(r.missingKeys);
    // Fabric 缺的 key 都在 Quilt 缺少清單裡 ⇔ Quilt 有的 key Fabric 都有
    return (fabricMissing.get(comboKey(r)) ?? []).some((missing) => [...missing].every((k) => quiltMissing.has(k)));
  };
  return rows.some(shadowed) ? rows.filter((r) => !shadowed(r)) : rows;
}
