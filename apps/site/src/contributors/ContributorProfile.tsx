// apps/site/src/contributors/ContributorProfile.tsx
import { useEffect, useState } from 'react';
import { Avatar } from '../components/Avatar';
import type { FetchLike } from '../islands/api';
import { contributorsUrl, modUrl, SITE_SHORT_NAME } from '../lib/config';
import { contributorIdFromPath, getContributor, type ContributorProfileData } from './contributorsApi';
import { cs } from './strings';

type State = ContributorProfileData | 'loading' | 'missing' | 'error';

function Details({ p }: { readonly p: ContributorProfileData }) {
  const max = p.mods.reduce((m, x) => Math.max(m, x.count), 0);
  return (
    <article className="grid gap-6">
      <header className="card flex flex-wrap items-center gap-5 p-5 sm:p-6">
        <Avatar uuid={p.minecraftUuid} name={p.displayName} size={72} />
        <div className="min-w-0 flex-1">
          <h1 className="text-[28px] sm:text-[34px]">{p.displayName}</h1>
          {p.minecraftName && (
            <p className="mt-1 flex items-center gap-2 text-sm text-muted">
              <span>{p.minecraftName}</span>
              {!p.minecraftVerified && <span className="badge badge-muted">{cs.unverified}</span>}
            </p>
          )}
        </div>
        <p className="text-sm"><b className="block text-[22px] font-black tabular-nums">{p.published}</b>{cs.published(p.published)}</p>
      </header>
      <section aria-labelledby="contributor-mods" className="grid gap-3">
        <h2 id="contributor-mods" className="text-[22px] font-bold">{cs.mods}</h2>
        <ul className="card divide-y divide-line p-0">
          {p.mods.map((x) => (
            <li key={x.modId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-4 py-3 sm:px-[18px]">
              <a className="link truncate" href={modUrl(x.modId)}>{x.modId}</a>
              <span className="text-sm text-muted tabular-nums">{cs.published(x.count)}</span>
              <span aria-hidden="true" className="col-span-2 block h-1.5 max-w-sm overflow-hidden rounded-full bg-surface-3">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(4, Math.round((x.count / Math.max(max, 1)) * 100))}%` }} />
              </span>
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}

export default function ContributorProfile({ fetchImpl = fetch }: { readonly fetchImpl?: FetchLike }) {
  const [id] = useState(() => contributorIdFromPath(window.location.pathname));
  const [state, setState] = useState<State>(id === null ? 'missing' : 'loading');
  useEffect(() => {
    if (id === null) return undefined;
    let alive = true;
    void getContributor(id, fetchImpl).then((r) => {
      if (!alive) return;
      if (r.ok) setState(r.data.contributor);
      else setState(r.code === 'contributor_not_found' || r.code === 'invalid_body' ? 'missing' : 'error');
    });
    return () => { alive = false; };
  }, [id, fetchImpl]);
  useEffect(() => {
    if (typeof state === 'object') document.title = `${state.displayName} | ${cs.title} | ${SITE_SHORT_NAME}`;
  }, [state]);

  return (
    <div className="grid gap-6">
      {typeof state !== 'object' && <h1 className="sr-only">{cs.title}</h1>}
      {state === 'loading' && <p className="text-muted">{cs.loading}</p>}
      {state === 'error' && <p role="alert" className="text-danger">{cs.loadFailed}</p>}
      {state === 'missing' && <p>{cs.notFound}</p>}
      {typeof state === 'object' && <Details p={state} />}
      <p><a className="link" href={contributorsUrl()}>{cs.back}</a></p>
      <p className="text-hint">{cs.note}</p>
    </div>
  );
}
