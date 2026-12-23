import { useState } from 'react';
import type { AdminApi } from './adminApi';
import { s } from './strings';

type Status = 'partial' | 'reviewed';

export default function ModStatusControl({ api, modId }: { readonly api: AdminApi; readonly modId: string }) {
  const [status, setStatus] = useState<Status>('reviewed');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const queue = async () => {
    setBusy(true);
    const result = await api.setModStatus(modId, status);
    setBusy(false);
    setMessage(result.ok ? s.statusQueued : result.message);
  };
  return (
    <div className="card flex flex-wrap items-end gap-3 py-3">
      <label className="flex flex-col gap-1 text-sm font-medium">{s.modStatus}
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value as Status)}>
          <option value="reviewed">{s.statusReviewed}</option>
          <option value="partial">{s.statusPartial}</option>
        </select>
      </label>
      <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void queue()}>{s.queueStatus}</button>
      <p className="w-full text-hint">{s.statusHint}</p>
      {message && <span role="status" className="rounded-lg bg-primary-soft px-3 py-2 text-sm">{message}</span>}
    </div>
  );
}
