import { useCallback, useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { t } from '../i18n/zh-TW';
import { loadMe, type FetchLike } from '../islands/api';
import { modUrl } from '../lib/config';
import { ME_CHANGED_EVENT } from '../me/meApi';
import { RequestForm } from './RequestForm';
import { listRequests, projectUrl, setVote, withVote, type ModRequest } from './requestsApi';
import { rs } from './strings';

interface RowProps {
  readonly request: ModRequest;
  readonly canVote: boolean;
  readonly busy: boolean;
  readonly onVote: (request: ModRequest) => void;
}

function RequestRow({ request: r, canVote, busy, onVote }: RowProps) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-bold break-words">{r.modId ? <a className="hover:text-link" href={modUrl(r.modId)}>{r.name}</a> : r.name}</p>
        <a className="link inline-flex min-h-8 items-center gap-1 text-xs" href={projectUrl(r)} target="_blank" rel="noopener noreferrer"
          aria-label={`${rs.openOn(rs.platform[r.platform])}：${r.name}${t.common.newWindow}`}>
          {rs.platform[r.platform]}<Icon name="external" size={10} />
        </a>
      </div>
      {r.modId === null && canVote ? (
        <button type="button" className={`btn ${r.voted ? 'btn-primary' : 'btn-secondary'} tabular-nums`} aria-pressed={r.voted} disabled={busy}
          aria-label={rs.voteFor(r.name, r.votes)} onClick={() => onVote(r)}>
          <Icon name={r.voted ? 'check' : 'plus'} />{r.voted ? rs.voted : rs.vote}<span>{r.votes}</span>
        </button>
      ) : <span className="text-sm text-muted tabular-nums">{rs.votes(r.votes)}</span>}
      {r.modId !== null && <span className="badge badge-ok">{rs.coveredTag}</span>}
    </li>
  );
}

type ListState = readonly ModRequest[] | 'loading' | 'error';

function useRequests(fetchImpl: FetchLike) {
  const [list, setList] = useState<ListState>('loading');
  const [loggedIn, setLoggedIn] = useState(false);
  // 遞增後重新讀取；進行中的舊請求會被丟棄
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((n) => n + 1), []);
  useEffect(() => {
    let alive = true;
    void Promise.all([listRequests(fetchImpl), loadMe(fetchImpl)]).then(([requests, me]) => {
      if (!alive) return;
      setList(requests.ok ? requests.data.requests : 'error');
      setLoggedIn(me.ok && me.data.user !== null);
    });
    return () => { alive = false; };
  }, [fetchImpl, revision]);
  useEffect(() => {
    window.addEventListener(ME_CHANGED_EVENT, reload);
    return () => window.removeEventListener(ME_CHANGED_EVENT, reload);
  }, [reload]);
  return { list, setList, loggedIn, reload };
}

export default function RequestsPage({ fetchImpl = fetch }: { readonly fetchImpl?: FetchLike }) {
  const { list, setList, loggedIn, reload } = useRequests(fetchImpl);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const vote = async (r: ModRequest) => {
    if (busyId !== null) return;
    setBusyId(r.id);
    const result = await setVote(r.id, !r.voted, fetchImpl);
    setBusyId(null);
    setError(result.ok ? null : result.message);
    if (result.ok) setList((prev) => (typeof prev === 'string' ? prev : withVote(prev, r.id, result.data.voted)));
  };

  const all = typeof list === 'string' ? [] : list;
  const groups = [
    { title: rs.wanted, items: all.filter((r) => r.modId === null) },
    { title: rs.covered, items: all.filter((r) => r.modId !== null) },
  ].filter((g) => g.items.length > 0);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      {/* 手機上先看到許願表單，再看清單 */}
      <div className="lg:order-last">{list !== 'loading' && <RequestForm loggedIn={loggedIn} fetchImpl={fetchImpl} onRequested={reload} />}</div>
      <div className="grid gap-6">
        {error && <p role="alert" className="text-danger">{error}</p>}
        {list === 'loading' && <p className="text-muted">{rs.loading}</p>}
        {list === 'error' && (
          <div className="grid justify-items-start gap-3">
            <p role="alert" className="text-danger">{rs.loadFailed}</p>
            <button type="button" className="btn btn-secondary" onClick={reload}>{rs.retry}</button>
          </div>
        )}
        {typeof list !== 'string' && list.length === 0 && <p className="text-muted">{rs.empty}</p>}
        {groups.map((g) => (
          <section key={g.title(0)}>
            <h2 className="mb-3 text-lg font-bold">{g.title(g.items.length)}</h2>
            <ul className="card divide-y divide-line p-0">
              {g.items.map((r) => <RequestRow key={r.id} request={r} canVote={loggedIn} busy={busyId === r.id} onVote={(x) => void vote(x)} />)}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
