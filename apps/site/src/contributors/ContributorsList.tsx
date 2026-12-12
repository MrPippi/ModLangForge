// apps/site/src/contributors/ContributorsList.tsx
import { useEffect, useState } from 'react';
import { Avatar } from '../components/Avatar';
import type { FetchLike } from '../islands/api';
import { contributorsUrl, contributorUrl, modUrl } from '../lib/config';
import { listContributors, modFilterFromSearch, type ContributorSummary } from './contributorsApi';
import { cs } from './strings';

/** 長條寬度：以第一名為 100%，最少留一點寬度讓 1 條也看得到 */
function barWidth(count: number, max: number): string {
  return `${Math.max(4, Math.round((count / Math.max(max, 1)) * 100))}%`;
}

function Ranking({ list }: { readonly list: readonly ContributorSummary[] }) {
  const max = list.reduce((m, p) => Math.max(m, p.published), 0);
  return (
    <ol className="card divide-y divide-line p-0">
      {list.map((p, i) => (
        <li key={p.id} className="grid grid-cols-[1.75rem_auto_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-1 px-4 py-3.5 sm:px-[18px]">
          <span aria-hidden="true" className="text-center text-[15px] font-black text-subtle tabular-nums">{i + 1}</span>
          <Avatar uuid={p.minecraftUuid} name={p.displayName} size={32} />
          <div className="min-w-0">
            <a className="block truncate font-bold text-fg hover:text-link" href={contributorUrl(p.id)}>{p.displayName}</a>
            <span className="text-xs text-muted">{cs.modCount(p.mods)}</span>
            <span aria-hidden="true" className="mt-1.5 block h-1 overflow-hidden rounded-full bg-surface-3">
              <span className="block h-full rounded-full bg-primary" style={{ width: barWidth(p.published, max) }} />
            </span>
          </div>
          <span className="text-right text-[13px] whitespace-nowrap text-muted tabular-nums">{cs.published(p.published)}</span>
          {p.topMods.length > 0 && <span className="col-span-4 text-xs text-muted sm:col-start-3 sm:col-span-2">{p.topMods.join('、')}</span>}
        </li>
      ))}
    </ol>
  );
}

function HowToAppear() {
  return (
    <aside className="card grid content-start gap-3 p-5 lg:sticky lg:top-24">
      <h2 className="text-lg font-bold">{cs.joinTitle}</h2>
      <p className="text-sm text-muted">{cs.joinBody}</p>
      <div><a className="btn btn-primary" href="/mods/">{cs.joinCta}</a></div>
      <p className="text-hint">{cs.note}</p>
    </aside>
  );
}

export default function ContributorsList({ fetchImpl = fetch }: { readonly fetchImpl?: FetchLike }) {
  const [modId] = useState(() => modFilterFromSearch(window.location.search));
  const [state, setState] = useState<readonly ContributorSummary[] | 'loading' | 'error'>('loading');
  useEffect(() => {
    let alive = true;
    void listContributors(modId, fetchImpl).then((r) => {
      if (alive) setState(r.ok ? r.data.contributors : 'error');
    });
    return () => { alive = false; };
  }, [modId, fetchImpl]);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="grid gap-4">
        {modId && (
          <p className="flex flex-wrap gap-x-3 text-sm">
            <span className="font-semibold">{cs.forMod(modId)}</span>
            <a className="link" href={contributorsUrl()}>{cs.showAll}</a>
            <a className="link" href={modUrl(modId)}>{cs.modPage}</a>
          </p>
        )}
        {state === 'loading' && <p className="text-muted">{cs.loading}</p>}
        {state === 'error' && <p role="alert" className="text-danger">{cs.loadFailed}</p>}
        {typeof state !== 'string' && state.length === 0 && <p className="text-muted">{modId ? cs.emptyMod : cs.empty}</p>}
        {typeof state !== 'string' && state.length > 0 && <Ranking list={state} />}
      </div>
      <HowToAppear />
    </div>
  );
}
