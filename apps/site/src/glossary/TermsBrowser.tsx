import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import type { SharedTerm } from '@mlf/core/glossary';
import { Icon } from '../components/Icon';
import { useIncrementalList } from '../islands/useIncrementalList';
import { modUrl } from '../lib/config';
import { searchTerms, type TermsBody } from '../lib/terms';
import { gs } from './strings';
import { fetchTerms } from './termsApi';

const MAX_QUERY = 300;
const loadTerms = () => fetchTerms();

function TermRow({ term, names }: { readonly term: SharedTerm; readonly names: TermsBody['mods'] }) {
  return (
    <li className="grid gap-x-6 gap-y-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
      <div>
        <p lang="en" className="font-bold break-words">{term.en}</p>
        <p className="text-xs text-muted tabular-nums">{gs.modCount(term.modCount)}</p>
      </div>
      <div className="grid content-start">
        {term.variants.map((v) => (
          <details key={v.zh} className="group">
            <summary aria-label={gs.usedBy(v.zh, v.modIds.length)} className="flex min-h-9 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 break-words">{v.zh}</span>
              <span className="text-xs text-muted tabular-nums">{v.modIds.length}</span>
              <Icon name="chevronDown" size={10} className="text-muted transition-transform group-open:rotate-180" />
            </summary>
            <ul className="flex flex-wrap gap-x-4 pb-2 text-sm">
              {v.modIds.map((id) => <li key={id}><a className="link inline-flex min-h-8 items-center" href={modUrl(id)}>{names[id] ?? id}</a></li>)}
            </ul>
          </details>
        ))}
      </div>
    </li>
  );
}

function useTerms(load: () => Promise<TermsBody>) {
  const [body, setBody] = useState<TermsBody | 'loading' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    load().then((b) => { if (alive) setBody(b); }, (err: unknown) => {
      if (import.meta.env.DEV) console.error('terms load failed', err);
      if (alive) setBody('error');
    });
    return () => { alive = false; };
  }, [load, attempt]);
  const retry = useCallback(() => {
    setBody('loading');
    setAttempt((n) => n + 1);
  }, []);
  return { body, retry };
}

export default function TermsBrowser({ load = loadTerms }: { readonly load?: () => Promise<TermsBody> }) {
  const { body, retry } = useTerms(load);
  const [query, setQuery] = useState(() => (new URLSearchParams(window.location.search).get('q') ?? '').slice(0, MAX_QUERY));
  const [onlyMixed, setOnlyMixed] = useState(false);
  const deferred = useDeferredValue(query);
  const ready = typeof body !== 'string';
  const shown = useMemo(() => {
    if (typeof body === 'string') return [];
    return searchTerms(body.terms, deferred).filter((t) => !onlyMixed || t.variants.length > 1);
  }, [body, deferred, onlyMixed]);
  const { visible, hasMore, sentinelRef } = useIncrementalList(shown, `${deferred}|${onlyMixed}`);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <input type="search" className="input w-full sm:w-96" aria-label={gs.searchLabel} placeholder={gs.searchPlaceholder} maxLength={MAX_QUERY} value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-primary" checked={onlyMixed} onChange={(e) => setOnlyMixed(e.target.checked)} />{gs.onlyMixed}
        </label>
        <p role="status" className="text-sm text-muted tabular-nums">{ready ? gs.count(shown.length) : ''}</p>
      </div>
      {body === 'loading' && <p className="text-muted">{gs.loading}</p>}
      {body === 'error' && (
        <div className="grid justify-items-start gap-3">
          <p role="alert" className="text-danger">{gs.loadFailed}</p>
          <button type="button" className="btn btn-secondary" onClick={retry}>{gs.retry}</button>
        </div>
      )}
      {ready && shown.length === 0 && <p className="text-muted">{gs.empty}</p>}
      {ready && shown.length > 0 && (
        <ul className="card divide-y divide-line p-0">{visible.map((term) => <TermRow key={term.en} term={term} names={body.mods} />)}</ul>
      )}
      {hasMore && <div ref={sentinelRef} aria-hidden="true" className="h-px" />}
    </div>
  );
}
