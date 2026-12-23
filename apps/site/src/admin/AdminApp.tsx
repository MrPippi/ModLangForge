import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Icon } from '../components/Icon';
import { loadMe, type FetchLike, type Me } from '../islands/api';
import { createAdminApi, type Role } from './adminApi';
import BlocksPanel from './BlocksPanel';
import DirectEditor from './DirectEditor';
import PublishPanel from './PublishPanel';
import RequestsPanel from './RequestsPanel';
import ReviewQueue from './ReviewQueue';
import { s } from './strings';
import UsersPanel from './UsersPanel';

type Tab = keyof typeof s.tabs;
const TABS: readonly { readonly id: Tab; readonly adminOnly: boolean }[] = [
  { id: 'review', adminOnly: false },
  { id: 'edit', adminOnly: false },
  { id: 'publish', adminOnly: true },
  { id: 'requests', adminOnly: true },
  { id: 'users', adminOnly: true },
  { id: 'blocks', adminOnly: true },
];

/** 頁面標題列：標題與目前身分；各狀態（載入、未登入、無權限）共用 */
function Shell({ role, children }: { readonly role?: Role; readonly children: ReactNode }) {
  return (
    <div>
      <div className="page-head flex flex-wrap items-center gap-3">
        <h1 className="text-[28px] sm:text-[34px]">{s.title}</h1>
        {role && <span className="badge badge-ok">{s.roles[role]}</span>}
      </div>
      {children}
    </div>
  );
}

function Guard({ children }: { readonly children: ReactNode }) {
  return (
    <div className="card grid justify-items-center gap-3 px-5 py-14 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-primary-soft text-link"><Icon name="shield" size={24} /></span>
      <p className="text-base font-medium">{children}</p>
      <a className="btn btn-secondary" href="/">{s.backHome}</a>
    </div>
  );
}

export default function AdminApp({ fetchImpl = fetch }: { readonly fetchImpl?: FetchLike }) {
  const api = useMemo(() => createAdminApi(fetchImpl), [fetchImpl]);
  const [me, setMe] = useState<Me | 'error' | null>(null);
  const [tab, setTab] = useState<Tab>('review');
  useEffect(() => {
    void loadMe(fetchImpl).then((r) => setMe(r.ok ? r.data : 'error'));
  }, [fetchImpl]);

  if (me === null) return <Shell><p className="text-muted">{s.loading}</p></Shell>;
  if (me === 'error') return <Shell><p role="alert" className="text-danger">{s.loadFailed}</p></Shell>;
  if (!me.user) return <Shell><Guard>{s.needLogin}</Guard></Shell>;
  if (me.user.role === 'contributor') return <Shell><Guard>{s.forbidden}</Guard></Shell>;
  const isAdmin = me.user.role === 'admin';
  const tabs = TABS.filter((t) => isAdmin || !t.adminOnly);
  const scope = me.user.role === 'reviewer' && me.user.reviewMods && me.user.reviewMods.length > 0 ? me.user.reviewMods : null;

  return (
    <Shell role={me.user.role}>
      {scope && <p className="mb-4 text-sm text-muted">{s.scopeSummary(scope.length)}</p>}
      <div role="tablist" aria-label={s.title} className="mb-5 flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id}
            className="-mb-px inline-flex min-h-11 cursor-pointer items-center border-b-2 border-transparent px-3.5 text-sm font-medium whitespace-nowrap text-muted hover:text-fg aria-selected:border-primary aria-selected:text-fg" onClick={() => setTab(t.id)}>
            {s.tabs[t.id]}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={s.tabs[tab]}>
        {tab === 'review' && <ReviewQueue api={api} fetchImpl={fetchImpl} isAdmin={isAdmin} />}
        {tab === 'edit' && <DirectEditor api={api} fetchImpl={fetchImpl} />}
        {tab === 'publish' && isAdmin && <PublishPanel api={api} />}
        {tab === 'users' && isAdmin && <UsersPanel api={api} fetchImpl={fetchImpl} selfId={me.user.id} />}
        {tab === 'requests' && isAdmin && <RequestsPanel api={api} />}
        {tab === 'blocks' && isAdmin && <BlocksPanel api={api} />}
      </div>
    </Shell>
  );
}
