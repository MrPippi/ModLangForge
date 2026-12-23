import type { ExportResult } from '@mlf/core/export';
import { revisionFor } from '../lib/revision';
import { type DownloadRecord, forgetDownload, localDate, logDownload, type LoggedMod, recordKey } from './downloadLog';
import type { ModPayload } from './downloadPack';
import type { ModpackPayload } from './downloadModpack';

/** 有任何一個沒有指紋（快取到舊版 API）就回傳 null，避免紀錄少了模組、重新下載時漏掉 */
function loggedMods(payloads: readonly ModPayload[], mcVersion: string): LoggedMod[] | null {
  const mods = payloads.flatMap(({ meta, revisions }) => {
    const revision = revisionFor(revisions, mcVersion);
    return revision === null ? [] : [{ id: meta.modId, name: meta.name, revision }];
  });
  return mods.length === payloads.length ? mods : null;
}

/** 記下這次下載的內容，之後才能比對有沒有新翻譯 */
export function logModsDownload(payloads: readonly ModPayload[], mcVersion: string): void {
  const mods = loggedMods(payloads, mcVersion);
  if (mods !== null && mods.length > 0) logDownload({ kind: 'mods', mcVersion, date: localDate(), mods });
}

export function logModpackDownload({ meta, revision }: ModpackPayload, payloads: readonly ModPayload[]): void {
  const { mcVersion } = meta.source;
  const mods = loggedMods(payloads, mcVersion);
  if (revision === undefined || mods === null) return;
  logDownload({ kind: 'modpack', id: meta.id, name: meta.name, own: revision, mcVersion, date: localDate(), mods });
}

/** 依下載紀錄重新產生同一個資源包，並更新紀錄；已下架的模組略過 */
export async function redownload(record: DownloadRecord, onSave: (result: ExportResult) => void): Promise<string> {
  if (record.kind === 'modpack') {
    const { buildModpackResourcePack, fetchIncludedMods, fetchModpackData } = await import('./downloadModpack');
    const pack = await fetchModpackData(record.id);
    const mods = await fetchIncludedMods(pack);
    const result = await buildModpackResourcePack(pack, mods);
    if (!result) throw new Error(`modpack ${record.id} has no pack to download`);
    onSave(result);
    logModpackDownload(pack, mods);
    return result.fileName;
  }
  const { buildPack, fetchModData } = await import('./downloadPack');
  const payloads = (await Promise.all(record.mods.map((m) => fetchModData(m.id)))).filter((p): p is ModPayload => p !== null);
  if (payloads.length === 0) throw new Error('every mod in this pack is gone');
  const result = await buildPack(payloads, record.mcVersion);
  onSave(result);
  // 有模組下架時新紀錄可能是另一個 key，先移除舊的
  forgetDownload(recordKey(record));
  logModsDownload(payloads, record.mcVersion);
  return result.fileName;
}
