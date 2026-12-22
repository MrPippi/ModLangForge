import { useState } from 'react';
import type { FetchLike } from '../islands/api';
import { TranslationTable } from '../translator/ui/TranslationTable';
import type { AdminApi } from './adminApi';
import ModStatusControl from './ModStatusControl';
import { s } from './strings';
import { useDirectEdit, type Message } from './useDirectEdit';

function MessageLine({ message }: { readonly message: Message | null }) {
  if (!message) return null;
  const error = message.kind === 'error';
  return <p role={error ? 'alert' : 'status'} className={error ? 'rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger' : 'rounded-lg bg-primary-soft px-3 py-2 text-sm'}>{message.text}</p>;
}

export default function DirectEditor({ api, fetchImpl }: { readonly api: AdminApi; readonly fetchImpl: FetchLike }) {
  const [modInput, setModInput] = useState('');
  const edit = useDirectEdit(api, fetchImpl);
  return (
    <div className="flex flex-col gap-4">
      <form className="card flex flex-wrap items-end gap-3 py-3" onSubmit={(e) => { e.preventDefault(); void edit.open(modInput); }}>
        <label className="flex flex-col gap-1 text-sm font-medium">{s.modIdLabel}
          <input className="input" value={modInput} onChange={(e) => setModInput(e.target.value)} />
        </label>
        <button type="submit" className="btn btn-primary">{s.open}</button>
      </form>
      {edit.loading && <p role="status" className="text-muted">{s.loading}</p>}
      <MessageLine message={edit.message} />
      {edit.loaded?.draftsFailed && <p role="alert" className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-fg">{s.draftsFailed}</p>}
      {edit.loaded && (
        <>
          <ModStatusControl key={edit.loaded.modId} api={api} modId={edit.loaded.modId} />
          <p className="text-hint">{s.draftHint}</p>
          <input className="input" aria-label={s.search} value={edit.query} onChange={(e) => edit.setQuery(e.target.value)} />
          <div className="flex h-[70vh] flex-col overflow-hidden rounded-xl bg-surface shadow-card">
            <TranslationTable hits={edit.hits} showModId={false} showReference={false} autoCommit={false} onCommit={(m, k, v) => void edit.commit(m, k, v)} />
          </div>
        </>
      )}
    </div>
  );
}
