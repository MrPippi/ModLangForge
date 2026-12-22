import { useState } from 'react';
import type { ExportResult } from '@mlf/core/export';
import { Icon } from '../components/Icon';
import { t } from '../i18n/zh-TW';
import { formatDate } from '../lib/format';
import { saveBlob } from '../lib/saveBlob';
import { type DownloadRecord, forgetDownload, recordKey } from './downloadLog';
import { type PackUpdate, type RevisionsLoader, usePackUpdates } from './packUpdates';
import { redownload } from './redownload';

interface UpdatesPanelProps {
  readonly load?: RevisionsLoader;
  readonly onSave?: (result: ExportResult) => void;
}

function recordName(record: DownloadRecord): string {
  if (record.kind === 'modpack') return record.name;
  return record.mods.length === 1 ? record.mods[0]!.name : t.updates.merged(record.mods.length);
}

function UpdateRow({ update, busy, onDownload }: { readonly update: PackUpdate; readonly busy: string | null; readonly onDownload: () => void }) {
  const { record, changed } = update;
  const key = recordKey(record);
  const name = recordName(record);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5">
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-bold">{name}</p>
        <p className="text-hint">{t.updates.info(record.mcVersion, formatDate(record.date))}</p>
        {(record.kind === 'modpack' || record.mods.length > 1) && changed.length > 0 && <p className="text-sm text-muted">{t.updates.changed(changed.map((m) => m.name))}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" disabled={busy !== null} aria-label={t.updates.redownloadNamed(name)} onClick={onDownload}>
          {busy === key ? t.download.working : <><Icon name="download" />{t.updates.redownload}</>}
        </button>
        <button type="button" className="btn btn-quiet" disabled={busy !== null} aria-label={t.updates.dismissNamed(name)} onClick={() => forgetDownload(key)}>{t.updates.dismiss}</button>
      </div>
    </li>
  );
}

/** 合併資源包頁：列出下載過、之後有新翻譯的資源包，可以一鍵重新下載 */
export function UpdatesPanel({ load, onSave = saveBlob }: UpdatesPanelProps) {
  const found = usePackUpdates(load);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<{ readonly keys: readonly string[]; readonly fileName: string | null }>({ keys: [], fileName: null });
  const [failed, setFailed] = useState(false);
  // 剛重新下載過的不再列出：這一頁的指紋可能比剛下載的內容舊
  const updates = found.filter((u) => !done.keys.includes(recordKey(u.record)));

  const download = async (record: DownloadRecord) => {
    const key = recordKey(record);
    setBusy(key);
    setFailed(false);
    try {
      const fileName = await redownload(record, onSave);
      setDone((prev) => ({ keys: [...prev.keys, key], fileName }));
    } catch (err) {
      if (import.meta.env.DEV) console.error('redownload failed', err);
      setFailed(true);
    } finally {
      setBusy(null);
    }
  };

  if (updates.length === 0 && done.fileName === null) return null;
  return (
    <section aria-labelledby="updates-title" className="card p-5">
      <h2 id="updates-title" className="text-lg font-bold">{t.updates.title}</h2>
      {updates.length > 0 && <p className="mt-1.5 text-sm text-muted">{t.updates.lead}</p>}
      <ul className="divide-y divide-line">
        {updates.map((u) => <UpdateRow key={recordKey(u.record)} update={u} busy={busy} onDownload={() => void download(u.record)} />)}
      </ul>
      <p role="status" className="text-sm font-medium text-link not-empty:mt-2">{done.fileName === null ? '' : t.updates.done(done.fileName)}</p>
      {failed && <p role="alert" className="mt-2 text-sm text-danger">{t.download.failed}</p>}
      <p className="mt-2 text-hint">{t.updates.privacy}</p>
    </section>
  );
}
