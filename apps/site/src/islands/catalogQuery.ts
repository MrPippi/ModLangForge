import { useEffect } from 'react';
import { LOADERS } from '@mlf/core/catalog';
import { SUMMARY_STATUSES } from '../lib/summary';
import { ALL, type ModFilter, SORT_KEYS, type SortKey } from './filterMods';
import { isGameVersion } from './gameVersion';

export interface CatalogView {
  readonly filter: ModFilter;
  readonly sort: SortKey;
}

const DEFAULT_SORT: SortKey = 'name';
const MAX_QUERY = 100;
/** 打字時不逐字更新網址；Safari 會限制 replaceState 的頻率 */
const WRITE_DELAY_MS = 250;
const PARAMS = ['q', 'loader', 'version', 'status', 'guide', 'sort'] as const;

function known(params: URLSearchParams, name: string, allowed: readonly string[]): string[] {
  return [...new Set(params.getAll(name))].filter((v) => allowed.includes(v));
}

/** 從網址讀取篩選與排序；不認得的值一律忽略 */
export function parseCatalogQuery(search: string): CatalogView {
  const params = new URLSearchParams(search);
  const version = params.get('version') ?? ALL;
  return {
    filter: {
      loaders: known(params, 'loader', LOADERS),
      version: isGameVersion(version) ? version : ALL,
      statuses: known(params, 'status', SUMMARY_STATUSES),
      query: (params.get('q') ?? '').slice(0, MAX_QUERY),
      guideOnly: params.get('guide') === '1',
    },
    sort: SORT_KEYS.find((k) => k === params.get('sort')) ?? DEFAULT_SORT,
  };
}

/** 把篩選與排序寫進 search 字串；預設值不寫，其他參數保留 */
export function withCatalogQuery(search: string, { filter, sort }: CatalogView): string {
  const params = new URLSearchParams(search);
  PARAMS.forEach((name) => params.delete(name));
  const query = filter.query.trim();
  if (query !== '') params.set('q', query);
  filter.loaders.forEach((l) => params.append('loader', l));
  if (filter.version !== ALL) params.set('version', filter.version);
  filter.statuses.forEach((s) => params.append('status', s));
  if (filter.guideOnly) params.set('guide', '1');
  if (sort !== DEFAULT_SORT) params.set('sort', sort);
  const text = params.toString();
  return text === '' ? '' : `?${text}`;
}

/** 讓網址跟著篩選走，重新整理、返回上一頁或分享網址時能還原 */
export function useCatalogUrl({ filter, sort }: CatalogView): void {
  useEffect(() => {
    const timer = setTimeout(() => {
      const { pathname, search, hash } = window.location;
      const next = withCatalogQuery(search, { filter, sort });
      if (next !== search) window.history.replaceState(window.history.state, '', `${pathname}${next}${hash}`);
    }, WRITE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [filter, sort]);
}
