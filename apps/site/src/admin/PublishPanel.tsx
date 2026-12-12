import { useCallback, useEffect, useState } from 'react';
import type { AdminApi, PublishSummary } from './adminApi';
import { s } from './strings';
import { Icon } from '../components/Icon';

type Result = { readonly kind: 'ok' | 'error'; readonly text: string };

const STATUS_LABEL: Readonly<Record<string, string>> = { reviewed: s.statusReviewed, partial: s.statusPartial };
const statusLabel = (status: string): string => (Object.hasOwn(STATUS_LABEL, status) ? STATUS_LABEL[status] ?? status : status);

function ResultLine({ result }: { readonly result: Result | null }) {
  if (!result) return null;
  const error = result.kind === 'error';
  return <p role={error ? 'alert' : 'status'} className={error ? 'rounded-lg bg-danger-soft px-3 py-2 text-danger' : 'rounded-lg bg-primary-soft px-3 py-2'}>{result.text}</p>;
}

export default function PublishPanel({ api }: { readonly api: AdminApi }) {
  const [summary, setSummary] = useState<PublishSummary | 'loading' | 'error'>('loading');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const load = useCallback(async () => {
    const r = await api.publishSummary();
    setSummary(r.ok ? r.data : 'error');
  }, [api]);
  useEffect(() => {
    let alive = true;
    void api.publishSummary().then((r) => { if (alive) setSummary(r.ok ? r.data : 'error'); });
    return () => { alive = false; };
  }, [api]);

  const publish = async () => {
    if (busy) return;
    setBusy(true);
    setConfirming(false);
    setResult(null);
    const r = await api.publish();
    setBusy(false);
    if (r.ok) {
      const remaining = r.data.remainingMods > 0 ? s.remaining(r.data.remainingMods) : '';
      setResult({ kind: 'ok', text: `${s.published(r.data)}${remaining}` });
    } else {
      setResult({ kind: 'error', text: r.message });
    }
    await load();
  };

  const withdraw = async (id: number) => {
    if (busy) return;
    setBusy(true);
    setResult(null);
    const r = await api.withdrawStatusChange(id);
    setBusy(false);
    setResult(r.ok ? { kind: 'ok', text: s.withdrawn } : { kind: 'error', text: r.message });
    await load();
  };

  if (summary === 'loading') return <p className="text-muted">{s.loading}</p>;
  if (summary === 'error') {
    return (
      <div className="flex flex-col gap-3">
        <ResultLine result={result} />
        <p role="alert" className="text-danger">{s.loadFailed}</p>
      </div>
    );
  }
  const empty = summary.approved === 0 && summary.statusChanges.length === 0;
  return (
    <div className="flex flex-col gap-4">
      <div className="card grid gap-4 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
        <div className="grid gap-1">
          {empty ? <p className="text-muted">{s.nothing}</p> : <p className="text-[22px] font-bold">{s.approvedCount(summary.approved)}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {confirming && !busy ? (
            <>
              <button type="button" className="btn btn-primary btn-lg" onClick={() => void publish()}>{s.confirmPublish}</button>
              <button type="button" className="btn btn-secondary btn-lg" onClick={() => setConfirming(false)}>{s.cancel}</button>
            </>
          ) : (
            <button type="button" className="btn btn-primary btn-lg" disabled={busy || empty} onClick={() => setConfirming(true)}>{busy ? s.publishing : s.publish}</button>
          )}
        </div>
      </div>
      <ResultLine result={result} />
      {summary.mods.length > 0 && (
        <ul className="card grid gap-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {summary.mods.map((m) => <li key={m.modId} className="flex items-center justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2"><code>{m.modId}</code><span className="font-bold tabular-nums">{m.count}</span></li>)}
        </ul>
      )}
      {summary.statusChanges.length > 0 && (
        <div className="card text-sm">
          <p className="mb-2 font-medium text-muted">{s.pendingStatus}</p>
          <ul className="grid gap-1">
            {summary.statusChanges.map((x) => (
              <li key={x.id} className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5">{x.modId}<Icon name="arrowRight" size={11} className="text-subtle" /><span className="sr-only">{s.changesTo}</span>{statusLabel(x.status)}</span>
                <button type="button" className="btn btn-quiet btn-sm" disabled={busy} aria-label={s.withdrawFor(x.modId)} onClick={() => void withdraw(x.id)}>{s.withdraw}</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
