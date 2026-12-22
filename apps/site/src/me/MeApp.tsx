import { useEffect, useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import type { FetchLike } from '../islands/api';
import SuggestionList from '../islands/SuggestionList';
import { createMeApi, ME_CHANGED_EVENT, type UserProfile } from './meApi';
import MinecraftForm from './MinecraftForm';
import ProfileForm from './ProfileForm';
import { m } from './strings';

type State = UserProfile | 'loading' | 'anonymous' | 'error';

function HeaderCard({ profile }: { readonly profile: UserProfile }) {
  return (
    <div className="card flex items-center gap-4 p-5 sm:p-6">
      <Avatar uuid={profile.minecraftUuid} name={profile.displayName} size={48} />
      <div className="min-w-0">
        <p className="truncate text-xl font-black">{profile.displayName}</p>
        <p className="mt-1"><span className={profile.isPublic ? 'badge badge-ok' : 'badge badge-muted'}>{profile.isPublic ? m.publicOn : m.publicOff}</span></p>
      </div>
    </div>
  );
}

export default function MeApp({ fetchImpl = fetch }: { readonly fetchImpl?: FetchLike }) {
  const api = useMemo(() => createMeApi(fetchImpl), [fetchImpl]);
  const [state, setState] = useState<State>('loading');
  useEffect(() => {
    let alive = true;
    const load = () => void api.profile().then((r) => {
      if (!alive) return;
      if (r.ok) setState(r.data.profile);
      else setState(r.code === 'login_required' ? 'anonymous' : 'error');
    });
    load();
    // 在帳號選單登出（或換帳號）後重新載入，避免頁面還顯示舊使用者的表單
    window.addEventListener(ME_CHANGED_EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(ME_CHANGED_EVENT, load);
    };
  }, [api]);

  if (state === 'loading') return <p className="text-muted">{m.loading}</p>;
  if (state === 'error') return <p role="alert" className="text-danger">{m.loadFailed}</p>;
  return (
    <div className="grid gap-6">
      {state === 'anonymous' ? <p className="card">{m.needLogin}</p> : (
        <>
          <HeaderCard profile={state} />
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <ProfileForm api={api} profile={state} onSaved={setState} />
            <MinecraftForm api={api} profile={state} onSaved={setState} />
          </div>
        </>
      )}
      <section aria-labelledby="my-suggestions-title" className="card p-5 sm:p-6">
        <h2 id="my-suggestions-title" className="mb-3 text-[22px] font-bold">{m.mySuggestions}</h2>
        {state === 'anonymous' && <p className="mb-3 text-hint">{m.anonymousNote}</p>}
        {/* 登出或換帳號時重新掛載，避免留著上一位使用者的建議 */}
        <SuggestionList key={state === 'anonymous' ? 'anon' : state.id} fetchImpl={fetchImpl} />
      </section>
    </div>
  );
}
