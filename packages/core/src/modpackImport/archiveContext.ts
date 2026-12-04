import JSZip from 'jszip';
import { MAX_JAR_BYTES, MAX_UNCOMPRESSED_BYTES } from '../jar/errors';
import { ModpackImportError } from './errors';

export interface ArchiveReadOptions {
  /** 解壓後內容總上限（所有讀取的檔案共用），預設 MAX_UNCOMPRESSED_BYTES */
  readonly maxUncompressedBytes?: number;
}

/** 單次讀取的上下文；totalBytes 為所有已讀檔案共用的解壓後累計量（同 jar/readJar 的做法） */
export interface ArchiveContext {
  readonly zip: JSZip;
  readonly name: string;
  readonly limit: number;
  totalBytes: number;
}

const MB = 1024 * 1024;

async function loadZip(bytes: Uint8Array, name: string): Promise<JSZip> {
  if (bytes.byteLength > MAX_JAR_BYTES) throw new ModpackImportError(`${name} 超過 ${MAX_JAR_BYTES} bytes`);
  try {
    return await JSZip.loadAsync(bytes);
  } catch {
    throw new ModpackImportError(`${name} 不是有效的壓縮檔`);
  }
}

/** JSZip 的公開型別沒有列出 internalStream（瀏覽器與 Node 都能用的逐段解壓 API） */
interface ChunkStream {
  on(event: 'data', handler: (chunk: Uint8Array) => void): ChunkStream;
  on(event: 'error', handler: (err: Error) => void): ChunkStream;
  on(event: 'end', handler: () => void): ChunkStream;
  pause(): ChunkStream;
  resume(): ChunkStream;
}

/** 逐段解壓並累計位元組；超過 budget 立即停止，不會先把整個檔案解壓到記憶體 */
function inflateLimited(file: JSZip.JSZipObject, budget: number, onExceeded: () => Error): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const parts: Uint8Array[] = [];
    let size = 0;
    const stream = (file as unknown as { internalStream(type: 'uint8array'): ChunkStream }).internalStream('uint8array');
    stream
      .on('data', (chunk: Uint8Array) => {
        size += chunk.byteLength;
        if (size > budget) {
          stream.pause();
          reject(onExceeded());
          return;
        }
        parts.push(chunk);
      })
      .on('error', reject)
      .on('end', () => resolve(concatChunks(parts, size)))
      .resume();
  });
}

function concatChunks(parts: readonly Uint8Array[], size: number): Uint8Array {
  const out = new Uint8Array(size);
  parts.reduce((offset, part) => {
    out.set(part, offset);
    return offset + part.byteLength;
  }, 0);
  return out;
}

/** 讀取檔案文字並累計解壓後位元組（所有檔案共用上限），超過即中止解壓並丟錯 */
export async function readText(ctx: ArchiveContext, path: string): Promise<string> {
  const file = ctx.zip.file(path);
  if (!file) throw new ModpackImportError(`${ctx.name} 裡沒有 ${path}`);
  const tooBig = (): ModpackImportError => new ModpackImportError(`${ctx.name} 解壓後內容超過 ${Math.round(ctx.limit / MB)} MB 上限`);
  const bytes = await inflateLimited(file, ctx.limit - ctx.totalBytes, tooBig);
  ctx.totalBytes += bytes.byteLength;
  return new TextDecoder('utf-8').decode(bytes);
}

export async function openContext(bytes: Uint8Array, name: string, options?: ArchiveReadOptions): Promise<ArchiveContext> {
  const zip = await loadZip(bytes, name);
  return { zip, name, limit: options?.maxUncompressedBytes ?? MAX_UNCOMPRESSED_BYTES, totalBytes: 0 };
}
