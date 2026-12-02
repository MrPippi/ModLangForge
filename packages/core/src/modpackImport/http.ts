import { MAX_JAR_BYTES } from '../jar/errors';
import { ModpackImportError } from './errors';

export const USER_AGENT = 'ModLangForge/0.1 (+https://github.com/MrPippi/ModLangForge)';

export interface FetchInit {
  readonly method?: 'GET' | 'POST';
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: string;
  /** 帶金鑰的 API 請求用 'error'，避免金鑰隨轉址送到其他網域 */
  readonly redirect?: 'follow' | 'error' | 'manual';
}

export interface FetchResponse {
  readonly ok: boolean;
  readonly status: number;
  /** 手動處理轉址時讀取 Location；假 fetch 可省略 */
  readonly headers?: { get(name: string): string | null };
  json(): Promise<unknown>;
  arrayBuffer(): Promise<ArrayBuffer>;
  /** 有的話下載時改為串流讀取，超過上限即中止；假 fetch 可省略 */
  readonly body?: ReadableStream<Uint8Array> | null;
}

/** 腳本傳入全域 fetch；測試注入假 fetch */
export type FetchLike = (url: string, init?: FetchInit) => Promise<FetchResponse>;

/** fetch 本身的例外（連線中斷、DNS 失敗）也包成可讀錯誤；訊息只含網址，不含標頭 */
async function request(fetchImpl: FetchLike, url: string, init: FetchInit): Promise<FetchResponse> {
  let res: FetchResponse;
  try {
    res = await fetchImpl(url, init);
  } catch (err) {
    throw new ModpackImportError(`連線失敗 ${url}：${err instanceof Error ? err.message : String(err)}`);
  }
  if (!res.ok) throw new ModpackImportError(`HTTP ${res.status} ${url}`);
  return res;
}

/** 錯誤訊息只含狀態碼與網址，不含標頭（避免帶出金鑰） */
export async function fetchJson(fetchImpl: FetchLike, url: string, init: FetchInit = {}): Promise<unknown> {
  const res = await request(fetchImpl, url, { ...init, headers: { 'User-Agent': USER_AGENT, ...init.headers } });
  try {
    return await res.json();
  } catch {
    throw new ModpackImportError(`回應不是有效的 JSON ${url}`);
  }
}

/** 串流讀取，累計超過上限就取消下載，不會把超大檔案整包載入記憶體 */
async function readLimited(body: ReadableStream<Uint8Array>, url: string, maxBytes: number): Promise<Uint8Array> {
  const reader = body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new ModpackImportError(`${url} 超過 ${maxBytes} bytes`);
    }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  parts.reduce((offset, part) => {
    out.set(part, offset);
    return offset + part.byteLength;
  }, 0);
  return out;
}

/** 下載檔案；只帶 User-Agent，不帶任何 API 金鑰。先看 Content-Length，再以串流限制大小 */
export async function fetchBytes(fetchImpl: FetchLike, url: string, maxBytes: number = MAX_JAR_BYTES): Promise<Uint8Array> {
  const res = await request(fetchImpl, url, { headers: { 'User-Agent': USER_AGENT } });
  const declared = Number(res.headers?.get('content-length') ?? Number.NaN);
  if (declared > maxBytes) throw new ModpackImportError(`${url} 超過 ${maxBytes} bytes`);
  if (res.body) return readLimited(res.body, url, maxBytes);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength > maxBytes) throw new ModpackImportError(`${url} 超過 ${maxBytes} bytes`);
  return bytes;
}

export function chunk<T>(list: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
}
