import { useCallback, useEffect, useMemo, useState } from 'react';
import { lookupEntry } from '@mlf/core/review';
import { Icon } from '../components/Icon';
import { t } from '../i18n/zh-TW';
import { DATA_TIMEOUT_MS, modApiUrl } from '../lib/config';
import SuggestForm from './SuggestForm';
import { useModal } from './useModal';

type Strings = Readonly<Record<string, string>>;
type Entries = { readonly en: Strings; readonly zh: Strings } | 'error' | null;

interface Props {
  readonly modId: string;
  readonly fetchImpl?: typeof fetch;
}

const SEARCH_LIMIT = 50;

function useModEntries(modId: string, enabled: boolean, fetchImpl: typeof fetch) {
  const [state, setState] = useState<Entries>(null);
  useEffect(() => {
    if (!enabled || state !== null) return;
    fetchImpl(modApiUrl(modId), { signal: AbortSignal.timeout(DATA_TIMEOUT_MS) })
      .then((r) => (r.ok ? (r.json() as Promise<{ en_us?: Strings; zh_tw?: Strings }>) : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((b) => setState({ en: b.en_us ?? {}, zh: b.zh_tw ?? {} }), () => setState('error'));
  }, [enabled, state, modId, fetchImpl]);
  /** 讀取失敗時清掉結果，下次開啟（或按重試）重新讀取；成功結果保留 */
  const resetFailed = useCallback(() => setState((prev) => (prev === 'error' ? null : prev)), []);
  return { entries: state, resetFailed };
}

function useRowButtons(onPick: (key: string) => void): void {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const btn = (e.target as Element | null)?.closest<HTMLElement>('[data-suggest-key]');
      if (btn?.dataset.suggestKey) onPick(btn.dataset.suggestKey);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [onPick]);
}

function EntrySearch({ en, zh, onPick }: { readonly en: Strings; readonly zh: Strings; readonly onPick: (key: string) => void }) {
  const [query, setQuery] = useState('');
  const hits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q === '') return [];
    return Object.keys(en)
      .filter((k) => [k, en[k] ?? '', zh[k] ?? ''].some((s) => s.toLowerCase().includes(q)))
      .slice(0, SEARCH_LIMIT);
  }, [query, en, zh]);
  return (
    <div className="flex flex-col gap-2">
      <input data-autofocus className="input" aria-label={t.suggest.searchLabel} placeholder={t.suggest.searchPlaceholder} value={query} onChange={(e) => setQuery(e.target.value)} />
      {query.trim() !== '' && hits.length === 0 && <p className="text-sm text-muted">{t.suggest.noMatch}</p>}
      <ul className="divide-y divide-line overflow-hidden rounded-xl bg-surface-2">
        {hits.map((k) => (
          <li key={k}>
            <button type="button" className="min-h-11 w-full cursor-pointer px-3 py-2 text-left hover:bg-surface-3" onClick={() => onPick(k)}>
              <div>{en[k]}</div>
              <div className="text-xs text-muted">{zh[k] ?? t.modPage.untranslated}</div>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function SuggestDialog({ modId, fetchImpl = fetch }: Props) {
  const [key, setKey] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const { entries, resetFailed } = useModEntries(modId, key !== null || searching, fetchImpl);
  useRowButtons(setKey);
  const open = key !== null || searching;
  const close = useCallback(() => { setKey(null); setSearching(false); resetFailed(); }, [resetFailed]);
  const box = useModal(open, close);
  // 文字載入完成或切換到另一句時，對話框內容才出現：這時再把焦點移到輸入欄
  useEffect(() => {
    if (open) box.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }, [open, key, entries, box]);
  const entry = key !== null && entries !== null && entries !== 'error' ? lookupEntry(entries.en, entries.zh, key) : null;

  return (
    <>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSearching(true)}>{t.suggest.searchAll}</button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={t.suggest.title} className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 backdrop-blur-[2px] sm:items-center">
          <div ref={box} tabIndex={-1} className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-y-auto rounded-2xl bg-surface shadow-raise outline-none">
            <div className="flex items-center justify-between border-b border-line py-2 pr-2 pl-5">
              <h2 className="text-lg font-bold">{t.suggest.title}</h2>
              <button type="button" className="icon-btn" aria-label={t.suggest.close} onClick={close}><Icon name="close" size={18} /></button>
            </div>
            <div className="p-5">
            {entries === null && <p className="text-sm text-muted">{t.suggest.loading}</p>}
            {entries === 'error' && (
              <div className="flex flex-col items-start gap-3">
                <p role="alert" className="text-danger">{t.suggest.loadFailed}</p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={resetFailed}>{t.download.retry}</button>
              </div>
            )}
            {entries !== null && entries !== 'error' && key === null && <EntrySearch en={entries.en} zh={entries.zh} onPick={setKey} />}
            {entries !== null && entries !== 'error' && key !== null && !entry && <p className="text-sm text-muted">{t.suggest.noMatch}</p>}
            {entry && key !== null && (
              <SuggestForm key={key} modId={modId} entryKey={key} source={entry.source} current={entry.current} fetchImpl={fetchImpl} />
            )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
