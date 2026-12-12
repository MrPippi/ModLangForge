import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import type { MeApi, UserProfile } from './meApi';
import NoticeLine, { type Notice } from './NoticeLine';
import { m } from './strings';

interface Props {
  readonly api: MeApi;
  readonly profile: UserProfile;
  readonly onSaved: (profile: UserProfile) => void;
}

function Current({ profile }: { readonly profile: UserProfile }) {
  if (!profile.minecraftName) return null;
  return (
    <div className="flex items-center gap-3 rounded-xl bg-surface-2 p-3">
      <Avatar uuid={profile.minecraftUuid} name={profile.minecraftName} size={48} />
      <span className="font-semibold">{profile.minecraftName}</span>
      {!profile.minecraftVerified && <span className="badge badge-muted">{m.unverified}</span>}
    </div>
  );
}

export default function MinecraftForm({ api, profile, onSaved }: Props) {
  const [name, setName] = useState(profile.minecraftName ?? '');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const run = async (value: string | null) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    const r = await api.setMinecraft(value);
    setBusy(false);
    if (!r.ok) return setNotice({ kind: 'error', text: r.message });
    onSaved(r.data.profile);
    setName(r.data.profile.minecraftName ?? '');
    setNotice({ kind: 'ok', text: value === null ? m.mcCleared : m.saved });
  };

  return (
    <form className="card grid content-start gap-3 p-5 sm:p-6" aria-labelledby="mc-title" onSubmit={(e) => { e.preventDefault(); void run(name.trim() === '' ? null : name.trim()); }}>
      <h2 id="mc-title" className="text-base font-bold">{m.mcTitle}</h2>
      <Current profile={profile} />
      <label className="flex flex-col gap-1.5 text-sm font-medium">{m.mcName}
        <input className="input" value={name} maxLength={16} autoComplete="off" spellCheck={false} onChange={(e) => setName(e.target.value)} />
      </label>
      <p className="text-hint">{m.mcHint}</p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? m.checking : m.mcSave}</button>
        {profile.minecraftName && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void run(null)}>{m.mcClear}</button>}
      </div>
      <NoticeLine notice={notice} />
    </form>
  );
}
