import { useMemo, useRef, useState } from 'react';
import { LOADERS } from '@mlf/core/catalog';
import { t } from '../i18n/zh-TW';
import { SUMMARY_STATUSES, type ModSummary } from '../lib/summary';
import { ModCard } from '../components/ModCard';
import { ModRow } from '../components/ModRow';
import { LOADER_LABELS, STATUS_LABELS } from '../lib/format';
import { ALL, filterMods, SORT_KEYS, type SortKey, sortMods } from './filterMods';
import { sortVersions } from './pickVersion';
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

function SelectField(props: {
  readonly label: string;
  readonly value: string;
  readonly options: readonly Option[];
  readonly disabled: boolean;
  readonly onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-bold text-subtle">{props.label}</span>
      <select className="input" value={props.value} disabled={props.disabled} onChange={(e) => props.onChange(e.target.value)}>
        {props.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

const withAll = (options: readonly Option[]): Option[] => [{ value: ALL, label: t.mods.all }, ...options];
const LOADER_OPTIONS = withAll(LOADERS.map((l) => ({ value: l, label: LOADER_LABELS[l] })));
const STATUS_OPTIONS = withAll(SUMMARY_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] })));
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
  const [view, setView] = useViewMode();
  const statusRef = useRef<HTMLSpanElement>(null);
  const [loader, setLoader] = useState(ALL);
  const [version, setVersion] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const [sort, setSort] = useState<SortKey>('name');
  const ready = state.kind === 'ready';
  const all = ready ? state.mods : initial;
  const versionOptions = useMemo(() => withAll(sortVersions(all.flatMap((m) => m.mcVersions)).map((v) => ({ value: v, label: v }))), [all]);
  const shown = useMemo(
    () => (ready ? sortMods(filterMods(all, { loader, version, status }), sort) : all),
    [ready, all, loader, version, status, sort],
  );
  const { visible, hasMore, sentinelRef } = useIncrementalList(shown, `${loader}|${version}|${status}|${sort}|${state.kind}`);
  // 重試時按鈕會被移除，先把焦點移到持久存在的狀態區，避免掉到 <body>
  const handleRetry = () => {
    statusRef.current?.focus();
    retry();
  };

  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtered = loader !== ALL || version !== ALL || status !== ALL;
  const clearFilters = () => {
    setLoader(ALL);
    setVersion(ALL);
    setStatus(ALL);
  };
  const listClass = view === 'list' ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-1 gap-4 xl:grid-cols-2';

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {hydrated && (
          <>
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
          <aside
            id="catalog-filters"
            aria-label={t.mods.filtersLabel}
            className={`${filtersOpen ? 'card grid' : 'hidden'} gap-4 lg:sticky lg:top-20 lg:grid lg:p-0 lg:shadow-none lg:[background:transparent]`}
          >
            <SelectField label={t.mods.filterLoader} value={loader} options={LOADER_OPTIONS} disabled={!ready} onChange={setLoader} />
            <SelectField label={t.mods.filterVersion} value={version} options={versionOptions} disabled={!ready} onChange={setVersion} />
            <SelectField label={t.mods.filterStatus} value={status} options={STATUS_OPTIONS} disabled={!ready} onChange={setStatus} />
            {filtered && (
              <button type="button" className="btn btn-quiet btn-sm justify-self-start" onClick={clearFilters}>{t.mods.clearFilters}</button>
            )}
          </aside>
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
