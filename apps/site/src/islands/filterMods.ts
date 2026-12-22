import { byUpdatedDesc, type ModSummary } from '../lib/summary';

export const ALL = '';

/** 模組目錄的篩選條件；多選欄位空陣列代表不限 */
export interface ModFilter {
  readonly loaders: readonly string[];
  readonly version: string;
  readonly statuses: readonly string[];
  readonly query: string;
  readonly guideOnly: boolean;
}

export const NO_FILTER: ModFilter = { loaders: [], version: ALL, statuses: [], query: '', guideOnly: false };

export function isFiltering(f: ModFilter): boolean {
  return f.loaders.length > 0 || f.version !== ALL || f.statuses.length > 0 || f.query.trim() !== '' || f.guideOnly;
}

/** 多選切換：有就拿掉、沒有就加上，回傳新陣列 */
export function toggleValue(values: readonly string[], value: string): string[] {
  return values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
}

/** 同時選了版本與載入器時，內建繁中條目要那個版本真的有所選載入器之一的 jar */
function matchesPair(m: ModSummary, version: string, loaders: readonly string[]): boolean {
  if (version === ALL || loaders.length === 0 || m.versions === undefined) return true;
  return m.versions.some((v) => v.mcVersion === version && v.loaders.some((l) => loaders.includes(l)));
}

function matchesQuery(m: ModSummary, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q === '') return true;
  return [m.name, m.nameZh ?? '', ...m.aliases, m.summary, m.modId].some((text) => text.toLowerCase().includes(q));
}

export function filterMods(mods: readonly ModSummary[], filter: ModFilter): ModSummary[] {
  const { loaders, version, statuses, query, guideOnly } = filter;
  return mods.filter(
    (m) =>
      (loaders.length === 0 || m.loaders.some((l) => loaders.includes(l))) &&
      (version === ALL || m.mcVersions.includes(version)) &&
      matchesPair(m, version, loaders) &&
      (statuses.length === 0 || statuses.includes(m.status)) &&
      (!guideOnly || m.hasGuide) &&
      matchesQuery(m, query),
  );
}

export const SORT_KEYS = ['name', 'updated', 'percent', 'downloads'] as const;
export type SortKey = (typeof SORT_KEYS)[number];

const byName = (a: ModSummary, b: ModSummary): number => a.name.localeCompare(b.name);

const COMPARATORS: Readonly<Record<SortKey, (a: ModSummary, b: ModSummary) => number>> = {
  name: byName,
  updated: byUpdatedDesc,
  percent: (a, b) => b.percent - a.percent || byName(a, b),
  // 沒有下載量的排最後，再依名稱
  downloads: (a, b) => (b.downloads?.count ?? -1) - (a.downloads?.count ?? -1) || byName(a, b),
};

/** 回傳排序後的新陣列，不修改輸入 */
export function sortMods(mods: readonly ModSummary[], key: SortKey): ModSummary[] {
  return [...mods].sort(COMPARATORS[key]);
}
