import { useMemo, useRef, useState } from 'react';
import { t } from '../i18n/zh-TW';
import type { ModSummary } from '../lib/summary';
import { ModCard } from '../components/ModCard';
import { ModRow } from '../components/ModRow';
import { parseCatalogQuery, useCatalogUrl } from './catalogQuery';
import { ALL, filterMods, isFiltering, type ModFilter, NO_FILTER, SORT_KEYS, type SortKey, sortMods } from './filterMods';
import { rememberGameVersion } from './gameVersion';
import { CatalogFilters } from './CatalogFilters';
import { sortVersions } from './pickVersion';
import { useCartSync } from './cartStore';
import { useCatalogIndex } from './useCatalogIndex';
import { useHydrated } from './useHydrated';
import { useIncrementalList } from './useIncrementalList';
import { useViewMode } from './useViewMode';
import { ViewToggle } from './ViewToggle';
import { Icon } from '../components/Icon';

interface Option {
  readonly value: string;
  readonly label: string;
}

const SORT_OPTIONS: Option[] = SORT_KEYS.map((k) => ({ value: k, label: t.mods.sortLabels[k] }));

function LoadState({ kind, onRetry }: { readonly kind: 'loading' | 'error'; readonly onRetry: () => void }) {
  if (kind === 'loading') return <span className="flex min-h-11 items-center text-muted">{t.mods.loading}</span>;
  return (
    <span className="flex flex-wrap items-center gap-x-3 text-danger">
      {t.mods.loadFailed}
      <button type="button" className="link inline-flex min-h-11 items-center" onClick={onRetry}>{t.mods.retry}</button>
      <a href="/" className="link inline-flex min-h-11 items-center">{t.mods.useSearch}</a>
    </span>
  );
}

export default function ModsBrowser({ initial, total }: { readonly initial: readonly ModSummary[]; readonly total: number }) {
  const { state, retry } = useCatalogIndex();
  const hydrated = useHydrated();
  useCartSync();
  const [view, setView] = useViewMode();
  const statusRef = useRef<HTMLSpanElement>(null);
  // 網址上的條件要等目錄載入完才影響畫面，所以首次渲染仍與伺服器輸出一致
  const [initialView] = useState(() => parseCatalogQuery(typeof window === 'undefined' ? '' : window.location.search));
  const [filter, setFilter] = useState<ModFilter>(initialView.filter);
  const [sort, setSort] = useState<SortKey>(initialView.sort);
  useCatalogUrl({ filter, sort });
  const ready = state.kind === 'ready';
  const all = ready ? state.mods : initial;
  const versions = useMemo(() => sortVersions([...all.flatMap((m) => m.mcVersions), ...(filter.version === ALL ? [] : [filter.version])]), [all, filter.version]);
  const shown = useMemo(
    () => (ready ? sortMods(filterMods(all, filter), sort) : all),
    [ready, all, filter, sort],
  );
  const { visible, hasMore, sentinelRef } = useIncrementalList(shown, `${JSON.stringify(filter)}|${sort}|${state.kind}`);
  // 重試時按鈕會被移除，先把焦點移到持久存在的狀態區，避免掉到 <body>
  const handleRetry = () => {
    statusRef.current?.focus();
    retry();
  };

  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtered = isFiltering(filter);
  const changeFilter = (next: ModFilter) => {
    if (next.version !== ALL && next.version !== filter.version) rememberGameVersion(next.version);
    setFilter(next);
  };
  const clearFilters = () => setFilter(NO_FILTER);
  const listClass = view === 'list' ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-1 gap-4 xl:grid-cols-2';

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {hydrated && (
          <>
            <label className="relative flex w-full items-center sm:w-auto sm:min-w-64 sm:flex-1 lg:max-w-sm">
              <span className="pointer-events-none absolute left-3 text-subtle"><Icon name="search" size={15} /></span>
              <input
                type="search"
                className="input w-full pl-9"
                aria-label={t.mods.searchLabel}
                placeholder={t.mods.searchPlaceholder}
                value={filter.query}
                disabled={!ready}
                onChange={(e) => setFilter({ ...filter, query: e.target.value })}
              />
            </label>
            <button
              type="button"
              className="btn btn-secondary lg:hidden"
              aria-expanded={filtersOpen}
              aria-controls="catalog-filters"
              onClick={() => setFiltersOpen((o) => !o)}
            >
              <Icon name="filter" size={14} />
              {t.mods.filterToggle}
            </button>
            <label className="flex items-center gap-2">
              <span className="sr-only">{t.mods.sort}</span>
              <select className="input" value={sort} disabled={!ready} aria-label={t.mods.sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
            <span ref={statusRef} tabIndex={-1} aria-live="polite" className="text-sm outline-none">
              {state.kind !== 'ready' && <LoadState kind={state.kind} onRetry={handleRetry} />}
            </span>
          </>
        )}
        <span aria-live="polite" className="ml-auto flex min-h-11 items-center text-[13px] font-medium text-muted">{t.mods.count(ready ? shown.length : total)}</span>
        {hydrated && <ViewToggle mode={view} onChange={setView} />}
      </div>
      <div className={hydrated ? 'grid items-start gap-6 lg:grid-cols-[240px_minmax(0,1fr)]' : ''}>
        {hydrated && (
          <div className="grid content-start gap-3">
            <CatalogFilters id="catalog-filters" open={filtersOpen} mods={all} versions={versions} filter={filter} disabled={!ready} onChange={changeFilter} />
            {filtered && (
              <button type="button" className={`btn btn-quiet btn-sm justify-self-start ${filtersOpen ? '' : 'hidden lg:inline-flex'}`} onClick={clearFilters}>{t.mods.clearFilters}</button>
            )}
          </div>
        )}
        <div className="min-w-0">
          {shown.length === 0 ? (
            <div className="card grid place-items-center gap-2 py-14 text-center">
              <span className="grid size-12 place-items-center rounded-full bg-surface-2 text-muted"><Icon name="search" size={20} /></span>
              <p className="font-bold">{t.mods.none}</p>
              {filtered && (
                <>
                  <p className="text-hint">{t.mods.noneHint}</p>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>{t.mods.clearFilters}</button>
                </>
              )}
            </div>
          ) : (
            <ul aria-label={t.mods.listLabel} className={listClass}>
              {visible.map((m) => <li key={m.modId} className="min-w-0">{view === 'list' ? <ModRow mod={m} /> : <ModCard mod={m} />}</li>)}
            </ul>
          )}
          {hasMore && <div ref={sentinelRef} aria-hidden="true" className="h-px" />}
        </div>
      </div>
    </div>
  );
}
