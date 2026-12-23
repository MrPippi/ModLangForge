import { useCallback, useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { t } from '../i18n/zh-TW';
import { projectUrl } from '../requests/requestsApi';
import type { AdminApi, AdminRequest } from './adminApi';
import { s } from './strings';

/** 許願清單（含已隱藏）；隱藏後不會出現在許願頁，也不能再投票 */
export default function RequestsPanel({ api }: { readonly api: AdminApi }) {
  const [list, setList] = useState<readonly AdminRequest[] | 'loading' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await api.listRequests();
    setList(r.ok ? r.data.requests : 'error');
  }, [api]);
  useEffect(() => {
    let alive = true;
    void api.listRequests().then((r) => { if (alive) setList(r.ok ? r.data.requests : 'error'); });
    return () => { alive = false; };
  }, [api]);

  const toggle = async (r: AdminRequest) => {
    if (busy) return;
    setBusy(true);
    const result = await api.setRequestStatus(r.id, r.status === 'open' ? 'hidden' : 'open');
    setError(result.ok ? null : result.message);
    if (result.ok) await load();
    setBusy(false);
  };

  if (list === 'loading') return <p className="text-muted">{s.loading}</p>;
  if (list === 'error') return <p role="alert" className="text-danger">{s.loadFailed}</p>;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{s.requestsHint}</p>
      {error && <p role="alert" className="text-danger">{error}</p>}
      {list.length === 0 ? <p className="text-muted">{s.noRequests}</p> : (
        <ul className="card divide-y divide-line p-0">
          {list.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <a className="link inline-flex min-w-0 flex-1 items-center gap-1 break-words" href={projectUrl(r)} target="_blank" rel="noopener noreferrer">
                {r.name}<Icon name="external" size={10} /><span className="sr-only">{t.common.newWindow}</span>
              </a>
              {r.status === 'hidden' && <span className="badge badge-muted">{s.requestHidden}</span>}
              <span className="text-sm text-muted tabular-nums">{s.requestVotes(r.votes)}</span>
              <button type="button" className="btn btn-secondary" disabled={busy} aria-label={r.status === 'open' ? s.hideRequestNamed(r.name) : s.showRequestNamed(r.name)} onClick={() => void toggle(r)}>
                {r.status === 'open' ? s.hideRequest : s.showRequest}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
