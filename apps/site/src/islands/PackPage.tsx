import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { PACK_FORMATS } from '@mlf/core/export';
import type { ExportResult } from '@mlf/core/export';
import { Icon } from '../components/Icon';
import { InstallGuide } from '../components/InstallGuide';
import { ProgressRing } from '../components/ProgressRing';
import { t } from '../i18n/zh-TW';
import { formatLoaders } from '../lib/format';
import { modUrl } from '../lib/config';
import { useHydratedCart } from './cartStore';
import { buildPack, fetchModData, type ModPayload, saveBlob } from './downloadPack';
import { rememberGameVersion, useGameVersion } from './gameVersion';
import { ImportMods } from './ImportMods';
import { logModsDownload } from './redownload';
import { UpdatesPanel } from './UpdatesPanel';
import { pickCommonVersion, sortVersions } from './pickVersion';

const PACK_VERSIONS = PACK_FORMATS.map((f) => f.mcVersion);

type LoadState = { kind: 'ok'; payload: ModPayload } | { kind: 'gone' } | { kind: 'error' };
type FetchImpl = Parameters<typeof fetchModData>[1];

interface PackPageProps {
  readonly fetchImpl?: FetchImpl;
  readonly onSave?: (result: ExportResult) => void;
}

interface ModPayloads {
  readonly loaded: Readonly<Record<string, LoadState>>;
  readonly retry: (id: string) => void;
}

/** 每個 modId 只請求一次（進行中的請求不重複發出），失敗可重試 */
function useModPayloads(ids: readonly string[], fetchImpl: FetchImpl): ModPayloads {
  const [loaded, setLoaded] = useState<Readonly<Record<string, LoadState>>>({});
  const requested = useRef(new Set<string>());

  const load = useCallback((id: string) => {
    requested.current.add(id);
    fetchModData(id, fetchImpl).then(
      (payload) => setLoaded((prev) => ({ ...prev, [id]: payload ? { kind: 'ok', payload } : { kind: 'gone' } })),
      (err: unknown) => {
        if (import.meta.env.DEV) console.error('fetchModData failed', id, err);
        setLoaded((prev) => ({ ...prev, [id]: { kind: 'error' } }));
      },
    );
  }, [fetchImpl]);

  useEffect(() => {
    ids.filter((id) => !requested.current.has(id)).forEach(load);
  }, [ids, load]);

  const retry = useCallback((id: string) => {
    setLoaded((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => k !== id)));
    load(id);
  }, [load]);

  return { loaded, retry };
}

function progressOf(payload: ModPayload): { readonly translated: number; readonly total: number; readonly percent: number } {
  const keys = Object.keys(payload.en_us);
  const translated = keys.filter((k) => (payload.zh_tw[k] ?? '') !== '').length;
  return { translated, total: keys.length, percent: keys.length === 0 ? 0 : Math.round((translated / keys.length) * 100) };
}

function versionRange(versions: readonly string[]): string {
  const sorted = sortVersions(versions);
  const [newest] = sorted;
  const oldest = sorted[sorted.length - 1];
  if (newest === undefined || oldest === undefined) return '';
  return newest === oldest ? newest : `${oldest} – ${newest}`;
}

function Tile({ name }: { readonly name: string }) {
  return (
    <span aria-hidden="true" className="inline-grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-lg font-black text-link">
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

interface ItemRowProps {
  readonly id: string;
  readonly state: LoadState | undefined;
  readonly onRemove: () => void;
  readonly onRetry: () => void;
}

function ItemRow({ id, state, onRemove, onRetry }: ItemRowProps) {
  const ok = state?.kind === 'ok' ? state.payload : null;
  const label = ok ? ok.meta.name : id;
  return (
    <li className="flex items-center gap-3.5 px-4 py-3.5">
      <Tile name={label} />
      <div className="min-w-0 flex-1">
        {ok ? <a className="font-bold text-fg hover:text-link hover:underline" href={modUrl(id)}>{label}</a> : <span className="font-bold">{label}</span>}
        {ok && <p className="text-hint">Minecraft {versionRange(ok.meta.mcVersions)}・{formatLoaders(ok.meta.loaders)}</p>}
        {state === undefined && <span className="ml-2 text-xs text-muted">{t.pack.loading}</span>}
        {state?.kind === 'gone' && <span className="ml-2 text-xs text-warn">{t.pack.gone}</span>}
        {state?.kind === 'error' && <span className="ml-2 text-xs text-danger">{t.download.failed}</span>}
      </div>
      {state?.kind === 'error' && <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>{t.download.retry}</button>}
      {ok && (
        <span className="hidden shrink-0 sm:block">
          <ProgressRing {...progressOf(ok)} />
        </span>
      )}
      <button type="button" className="icon-btn" aria-label={t.pack.remove} title={t.pack.remove} onClick={onRemove}><Icon name="close" size={16} /></button>
    </li>
  );
}

function EmptyState() {
  return (
    <div className="card flex flex-col items-center gap-4 px-5 py-16 text-center">
      <span className="inline-grid size-16 place-items-center rounded-full bg-primary-soft text-link"><Icon name="bag" size={32} /></span>
      <p className="font-medium">{t.pack.empty}</p>
      <a className="btn btn-primary" href="/mods/">{t.pack.browse}<Icon name="arrowRight" size={14} /></a>
    </div>
  );
}

function Steps() {
  return (
    <>
      <h2 className="sr-only">{t.pack.howTitle}</h2>
      <ol className="grid gap-3 text-sm text-muted">
        {t.pack.howSteps.map((step, i) => (
          <li key={step} className="grid grid-cols-[28px_1fr] gap-3">
            <span aria-hidden="true" className="grid size-7 place-items-center rounded-full bg-primary-soft text-[13px] font-bold text-link">{i + 1}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <p className="text-hint">{t.pack.howNote}</p>
    </>
  );
}

export default function PackPage({ fetchImpl = fetch, onSave = saveBlob }: PackPageProps) {
  const cart = useHydratedCart();
  const { loaded, retry } = useModPayloads(cart.items, fetchImpl);
  const [chosen, setChosen] = useState<string | null>(null);
  const remembered = useGameVersion();
  const [downloaded, setDownloaded] = useState<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'working' | 'error'>('idle');
  const versionId = useId();

  const payloads = cart.items.flatMap((id) => {
    const s = loaded[id];
    return s?.kind === 'ok' ? [s.payload] : [];
  });
  const pick = pickCommonVersion(payloads.map((p) => p.meta.mcVersions));
  const version = chosen ?? remembered ?? pick.version;
  const pending = cart.items.filter((id) => loaded[id] === undefined).length;
  const failed = cart.items.filter((id) => loaded[id]?.kind === 'error').length;
  const canDownload = payloads.length > 0 && pending === 0 && failed === 0 && phase !== 'working';
  const totalTexts = payloads.reduce((sum, p) => sum + Object.values(p.zh_tw).filter((v) => v !== '').length, 0);
  const allSupport = payloads.every((p) => p.meta.mcVersions.includes(version));

  if (!cart.hydrated) return null;

  const changeVersion = (next: string) => {
    setChosen(next);
    rememberGameVersion(next);
  };

  const download = async () => {
    setPhase('working');
    setDownloaded(null);
    try {
      onSave(await buildPack(payloads, version));
      setDownloaded(version);
      logModsDownload(payloads, version);
      setPhase('idle');
    } catch (err) {
      if (import.meta.env.DEV) console.error('buildPack failed', err);
      setPhase('error');
    }
  };

  const top = <><UpdatesPanel /><ImportMods onVersion={changeVersion} /></>;
  if (cart.items.length === 0) return <div className="grid gap-6">{top}<EmptyState /></div>;

  return (
    <div className="grid gap-6">
      {top}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          <div className="mb-2.5 flex items-center justify-between gap-3">
            <h2 className="text-base font-bold">{t.pack.selected(cart.items.length)}</h2>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => cart.clear()}>{t.pack.clear}</button>
          </div>
          <ul className="card divide-y divide-line p-0">
            {cart.items.map((id) => <ItemRow key={id} id={id} state={loaded[id]} onRemove={() => cart.remove(id)} onRetry={() => retry(id)} />)}
          </ul>
          <a className="btn btn-secondary mt-3" href="/mods/"><Icon name="plus" size={14} />{t.pack.addMore}</a>
        </div>
        <section className="card grid gap-4 p-5 lg:sticky lg:top-32" aria-labelledby="pack-settings">
          <h2 id="pack-settings" className="text-lg font-bold">{t.pack.settings}</h2>
          {pick.fallback && chosen === null && remembered === null && <p className="rounded-lg bg-warn-soft p-3 text-sm text-fg">{t.pack.noCommonVersion}</p>}
          <div className="grid gap-1.5 text-sm">
            <label htmlFor={versionId} className="font-medium text-muted">{t.download.version}</label>
            <select id={versionId} className="input cursor-pointer" value={version} onChange={(e) => changeVersion(e.target.value)}>
              {PACK_VERSIONS.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
          {payloads.length > 0 && (
            <dl className="grid gap-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-muted">{t.pack.totalTexts}</dt><dd className="font-bold tabular-nums">{t.pack.textsCount(totalTexts)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">{t.pack.allSupport}</dt><dd className="font-bold">{allSupport ? t.pack.yes : t.pack.no}</dd></div>
            </dl>
          )}
          <button type="button" className="btn btn-primary btn-lg w-full" disabled={!canDownload} onClick={() => void download()}>
            {phase === 'working' ? t.download.working : <><Icon name="download" />{t.pack.download(payloads.length)}</>}
          </button>
          {failed > 0 && <p className="text-sm text-danger">{t.pack.unloaded(failed)}</p>}
          <InstallGuide version={downloaded} />
          {phase === 'error' && <p role="alert" className="text-sm text-danger">{t.download.failed}</p>}
          <hr className="border-line" />
          <Steps />
        </section>
      </div>
    </div>
  );
}
