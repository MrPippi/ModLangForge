import { useState } from 'react';
import { s } from './strings';

export function EditForm({ initial, busy, onConfirm, onCancel }: {
  readonly initial: string;
  readonly busy: boolean;
  readonly onConfirm: (text: string) => void;
  readonly onCancel: () => void;
}) {
  const [text, setText] = useState(initial);
  return (
    <div className="flex flex-col gap-2 border-t border-line bg-surface-2 px-4 py-3 sm:px-[18px]">
      <textarea className="input min-h-20 py-2" aria-label={s.editLabel} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex gap-2">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => onConfirm(text)}>{s.confirmApprove}</button>
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={onCancel}>{s.cancel}</button>
      </div>
    </div>
  );
}

export function RejectForm({ busy, onConfirm, onCancel }: {
  readonly busy: boolean;
  readonly onConfirm: (reason: string | undefined) => void;
  readonly onCancel: () => void;
}) {
  const [reason, setReason] = useState('');
  return (
    <div className="flex flex-col gap-2 border-t border-line bg-surface-2 px-4 py-3 sm:px-[18px]">
      <input className="input" aria-label={s.reasonLabel} value={reason} onChange={(e) => setReason(e.target.value)} />
      <div className="flex gap-2">
        <button type="button" className="btn btn-danger" disabled={busy} onClick={() => onConfirm(reason.trim() || undefined)}>{s.confirmReject}</button>
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={onCancel}>{s.cancel}</button>
      </div>
    </div>
  );
}
