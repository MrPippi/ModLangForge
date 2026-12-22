import { useEffect, useMemo, useRef, useState } from 'react';
import { BuiltinTag } from '../components/BuiltinTag';
import { Icon } from '../components/Icon';
import { t } from '../i18n/zh-TW';
import { githubRequestUrl } from '../lib/config';
import { formatPercent } from '../lib/format';
import { createSearchClient, type SearchClient, type SearchResult, SearchUnavailableError } from './searchClient';

const DEBOUNCE_MS = 200;

type SearchState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'done'; query: string; results: readonly SearchResult[] }
  | { kind: 'unavailable' };

/** 只把狀態摘要送進 live region，避免每次輸入都重唸整份結果清單 */
function liveMessage(state: SearchState): string {
  switch (state.kind) {
    case 'loading': return t.search.searching;
    case 'unavailable': return t.search.unavailableShort;
    case 'done': return t.search.resultCount(state.results.length);
    default: return '';
  }
}

function EmptyResult({ query }: { readonly query: string }) {
  return (
    <div className="card text-center">
      <p className="font-medium">{t.search.empty(query)}</p>
      <p className="mt-1 text-sm text-muted">{t.search.emptyHint}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-3">
        <a className="btn btn-primary" href="/translate/"><Icon name="upload" />{t.search.uploadCta}</a>
        <a className="btn btn-secondary" href={githubRequestUrl(query)} rel="noopener noreferrer" target="_blank">
          {t.search.requestCta}
          <Icon name="external" size={12} />
          <span className="sr-only">{t.common.newWindow}</span>
        </a>
      </div>
    </div>
  );
}

function ResultList({ results }: { readonly results: readonly SearchResult[] }) {
  return (
    <ul className="card divide-y divide-line overflow-hidden p-0 text-left">
      {results.map((r) => (
        <li key={r.url}>
          <a href={r.url} className="flex min-h-11 items-center justify-between gap-3 px-4 py-2 hover:bg-surface-2">
            <span className="truncate">{r.title}</span>
            {r.builtin && <BuiltinTag />}
            {!r.builtin && r.percent !== null && <span className="text-xs text-muted tabular-nums">{formatPercent(r.percent)}</span>}
          </a>
        </li>
      ))}
    </ul>
  );
}

interface SearchBoxProps {
  readonly client?: SearchClient;
  /** hero：首頁大搜尋框；compact：頁首的小搜尋框，結果以下拉方式顯示 */
  readonly variant?: 'hero' | 'compact';
}

function CompactResults({ state }: { readonly state: SearchState }) {
  if (state.kind === 'idle') return null;
  return (
    <div className="absolute inset-x-0 top-full z-40 mt-2 max-h-[70vh] overflow-y-auto rounded-xl border border-line bg-surface shadow-raise">
      {state.kind === 'loading' && <p aria-hidden="true" className="px-4 py-3 text-sm text-muted">{t.search.searching}</p>}
      {state.kind === 'unavailable' && <p className="px-4 py-3 text-sm text-muted">{t.search.unavailableShort}</p>}
      {state.kind === 'done' && state.results.length === 0 && (
        <p className="px-4 py-3 text-sm text-muted">
          {t.search.empty(state.query)}，<a className="link" href="/translate/">{t.search.uploadCta}</a>
        </p>
      )}
      {state.kind === 'done' && state.results.length > 0 && (
        <ul className="divide-y divide-line">
          {state.results.map((r) => (
            <li key={r.url}>
              <a href={r.url} className="flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-sm hover:bg-surface-2">
                <span className="truncate">{r.title}</span>
                {r.builtin && <BuiltinTag />}
                {!r.builtin && r.percent !== null && <span className="text-xs text-muted tabular-nums">{formatPercent(r.percent)}</span>}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function SearchBox({ client, variant = 'hero' }: SearchBoxProps) {
  const search = useMemo(() => client ?? createSearchClient(), [client]);
  const [query, setQuery] = useState('');
  const [state, setState] = useState<SearchState>({ kind: 'idle' });

  // 頁首下拉選單：焦點或點擊離開時收起（保留輸入的文字），回到輸入框再顯示
  const [dismissed, setDismissed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (variant !== 'compact') return undefined;
    const onPointer = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setDismissed(true);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [variant]);

  const onChange = (value: string) => {
    setDismissed(false);
    setQuery(value);
    setState(value.trim() === '' ? { kind: 'idle' } : { kind: 'loading' });
  };

  useEffect(() => {
    const q = query.trim();
    if (q === '') return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      search.search(q).then(
        (results) => !cancelled && setState({ kind: 'done', query: q, results }),
        (err: unknown) => {
          if (cancelled) return;
          if (import.meta.env.DEV && !(err instanceof SearchUnavailableError)) console.error('search failed', err);
          setState({ kind: 'unavailable' });
        },
      );
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, search]);

  if (variant === 'compact') {
    return (
      <div
        ref={root}
        className="relative"
        onKeyDown={(e) => e.key === 'Escape' && onChange('')}
        onFocus={() => setDismissed(false)}
        onBlur={(e) => e.relatedTarget !== null && !e.currentTarget.contains(e.relatedTarget) && setDismissed(true)}
      >
        <Icon name="search" size={15} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-subtle" />
        <input
          type="search"
          className="h-10 w-full rounded-lg border border-transparent bg-surface-2 pr-3 pl-10 text-sm text-fg placeholder:text-subtle focus-visible:border-primary focus-visible:bg-surface focus-visible:outline-none"
          aria-label={t.search.headerLabel}
          placeholder={t.search.headerPlaceholder}
          value={query}
          onChange={(e) => onChange(e.target.value)}
        />
        <p aria-live="polite" className="sr-only">{liveMessage(state)}</p>
        {!dismissed && <CompactResults state={state} />}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Icon name="search" size={18} className="pointer-events-none absolute top-1/2 left-5 -translate-y-1/2 text-subtle" />
        <input
          type="search"
          className="input min-h-15 w-full rounded-xl border-line py-3 pr-4 pl-13 text-base shadow-raise"
          aria-label={t.search.label}
          placeholder={t.search.placeholder}
          value={query}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      <p aria-live="polite" className="sr-only">{liveMessage(state)}</p>
      {state.kind === 'loading' && <p aria-hidden="true" className="text-sm text-muted">{t.search.searching}</p>}
      {state.kind === 'unavailable' && (
        <p className="text-sm text-muted">
          {t.search.unavailable}
          <a className="link" href="/mods/">{t.search.browseAll}</a>
        </p>
      )}
      {state.kind === 'done' && (state.results.length > 0 ? <ResultList results={state.results} /> : <EmptyResult query={state.query} />)}
    </div>
  );
}
