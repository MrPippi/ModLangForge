import JSZip from 'jszip';
import { JarError, MAX_JAR_BYTES } from './errors';
import { findLangFiles } from './findLangFiles';
import { readModMetadata } from './metadata';

export interface JarIdentity {
  /** 模組資訊檔宣告的 modId（不重複） */
  readonly modIds: readonly string[];
  /** 有英文語言檔的命名空間；資源包是依命名空間生效的 */
  readonly namespaces: readonly string[];
  /** 顯示用名稱；沒有模組資訊時為 null */
  readonly name: string | null;
}

/** 只辨識 jar 是哪個模組，不讀取語言檔內容 */
export async function identifyJar(data: ArrayBuffer | Uint8Array): Promise<JarIdentity> {
  if (data.byteLength > MAX_JAR_BYTES) throw new JarError('too-large', `jar exceeds ${MAX_JAR_BYTES} bytes`);
  const zip = await JSZip.loadAsync(data).catch((err: unknown) => {
    throw new JarError('not-zip', err instanceof Error ? err.message : String(err));
  });
  const paths = Object.values(zip.files).filter((f) => !f.dir).map((f) => f.name);
  const meta = await readModMetadata(zip);
  return {
    modIds: [...new Set(meta.map((m) => m.modId))],
    namespaces: [...new Set(findLangFiles(paths).filter((r) => r.locale === 'en_us').map((r) => r.namespace))],
    name: meta[0]?.name ?? null,
  };
}
