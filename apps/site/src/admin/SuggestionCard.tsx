import { useState } from 'react';
import { Icon } from '../components/Icon';
import type { ApiResult } from '../islands/api';
import type { AdminApi, AdminSuggestion } from './adminApi';
import { EditForm, RejectForm } from './SuggestionForms';
import { s } from './strings';

interface Props {
  readonly item: AdminSuggestion;
  readonly api: AdminApi;
  readonly isAdmin: boolean;
  readonly onDone: (message: string) => void;
}

type Mode = 'view' | 'edit' | 'reject' | 'block';
const REJECTABLE: readonly AdminSuggestion['status'][] = ['pending', 'approved', 'conflict'];

function Details({ item }: { readonly item: AdminSuggestion }) {
  return (
    <div className="grid gap-3 px-4 py-4 sm:px-[18px]">
      <div className="grid gap-2.5 md:grid-cols-2">
        <div className="grid gap-1 text-[13px] text-muted">
          <span>{s.base}</span>
          <div className="min-h-11 rounded-lg bg-surface-2 px-3 py-2.5 text-[15px] whitespace-pre-wrap text-fg">{item.baseTarget ?? '—'}</div>
        </div>
        <div className="grid gap-1 text-[13px] text-muted">
          <span>{s.proposedLabel}</span>
          <p className="min-h-11 rounded-lg bg-primary-soft px-3 py-2.5 text-[15px] whitespace-pre-wrap text-fg">{item.proposed}</p>
        </div>
      </div>
      {item.note && <div className="text-sm text-muted">{s.note}：{item.note}</div>}
      {item.reviewNote && <div className="text-sm text-muted">{item.reviewNote}</div>}
    </div>
  );
}

function MetaRow({ item }: { readonly item: AdminSuggestion }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3 text-[13px] text-muted sm:px-[18px]">
      <span className="font-bold text-fg">#{item.id}</span>
      <span>{item.authorName ?? s.anonymous} · {item.createdAt.slice(0, 10)}</span>
      <span className={item.status === 'pending' ? 'badge badge-warn' : 'badge badge-muted'}>{s.status[item.status]}</span>
      {item.formatWarning && <span className="badge badge-danger gap-1"><Icon name="warning" size={12} />{s.formatWarning}</span>}
    </div>
  );
}

export default function SuggestionCard({ item, api, isAdmin, onDone }: Props) {
  const [mode, setMode] = useState<Mode>('view');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<ApiResult<unknown>>, message: string) => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    const result = await action();
    setBusy(false);
    if (result.ok) onDone(message);
    else setError(result.message);
    return result.ok;
  };
  const confirmBlock = async () => {
    const done = await run(() => api.addBlock(item.authorSubject, s.blockReason(item.id)), s.blocked);
    if (done) setMode('view');
  };
  const back = () => setMode('view');
  const pending = item.status === 'pending';

  return (
    <article aria-label={s.cardLabel(item.id)} className="card overflow-hidden p-0">
      <MetaRow item={item} />
      <Details item={item} />
      {error && <p role="alert" className="mx-4 mb-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger sm:mx-[18px]">{error}</p>}
      {mode === 'view' && (
        <div className="flex flex-wrap gap-2 border-t border-line bg-surface-2 px-4 py-3 sm:px-[18px]">
          {pending && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void run(() => api.approve(item.id), s.approved)}>{s.approve}</button>}
          {pending && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setMode('edit')}>{s.editApprove}</button>}
          {REJECTABLE.includes(item.status) && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setMode('reject')}>{s.reject}</button>}
          {isAdmin && <button type="button" className="btn btn-quiet ml-auto text-danger hover:bg-danger-soft" disabled={busy} onClick={() => setMode('block')}>{s.blockAuthor}</button>}
        </div>
      )}
      {mode === 'edit' && <EditForm busy={busy} initial={item.proposed} onCancel={back} onConfirm={(text) => void run(() => api.approve(item.id, text), s.approved)} />}
      {mode === 'reject' && <RejectForm busy={busy} onCancel={back} onConfirm={(reason) => void run(() => api.reject(item.id, reason), s.rejected)} />}
      {mode === 'block' && (
        <div className="flex flex-wrap gap-2 border-t border-line bg-surface-2 px-4 py-3 sm:px-[18px]">
          <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void confirmBlock()}>{s.confirmBlock}</button>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={back}>{s.cancel}</button>
        </div>
      )}
    </article>
  );
}
