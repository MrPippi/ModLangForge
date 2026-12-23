import { useEffect, useState } from 'react';
import { API_TIMEOUT_MS } from '../lib/config';
import { hasNewTexts, REVISIONS_API, revisionFor, type RevisionsBody } from '../lib/revision';
import { type DownloadRecord, type LoggedMod, useDownloads } from './downloadLog';

export interface PackUpdate {
  readonly record: DownloadRecord;
  /** 有新翻譯的模組；整合包只有自己的文字或收錄清單改變時為空陣列 */
  readonly changed: readonly LoggedMod[];
}

export type RevisionsLoader = () => Promise<RevisionsBody>;

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

export async function fetchRevisions(): Promise<RevisionsBody> {
  const res = await fetch(REVISIONS_API, { signal: AbortSignal.timeout(API_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${REVISIONS_API}`);
  const body: unknown = await res.json();
  if (!isObject(body) || body.version !== 1 || !isObject(body.mods) || !isObject(body.modpacks)) throw new Error('Invalid revisions payload');
  return body as unknown as RevisionsBody;
}

export function findUpdates(records: readonly DownloadRecord[], revisions: RevisionsBody): PackUpdate[] {
  return records.flatMap((record): PackUpdate[] => {
    const changed = record.mods.filter((m) => hasNewTexts(m.revision, revisionFor(revisions.mods[m.id], record.mcVersion)));
    if (record.kind === 'mods') return changed.length > 0 ? [{ record, changed }] : [];
    // 已下架的整合包不提醒
    const current = revisions.modpacks[record.id];
    if (current === undefined) return [];
    const logged = new Set(record.mods.map((m) => m.id));
    const differs = changed.length > 0 || current.own !== record.own || current.mods.some((id) => !logged.has(id));
    return differs ? [{ record, changed }] : [];
  });
}

/** 有新翻譯的下載紀錄；沒有下載過任何資源包時不發出請求。load 必須是穩定參考 */
export function usePackUpdates(load: RevisionsLoader = fetchRevisions): readonly PackUpdate[] {
  const records = useDownloads();
  const [revisions, setRevisions] = useState<RevisionsBody | null>(null);
  const needed = records.length > 0;
  useEffect(() => {
    if (!needed) return undefined;
    let active = true;
    load().then(
      (body) => { if (active) setRevisions(body); },
      // 只是提醒功能，讀不到就不顯示，下次開啟頁面再檢查
      (err: unknown) => { if (import.meta.env.DEV) console.error('fetchRevisions failed', err); },
    );
    return () => { active = false; };
  }, [needed, load]);
  return revisions === null ? [] : findUpdates(records, revisions);
}
