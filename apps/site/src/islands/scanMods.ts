import type { JarIdentity } from '@mlf/core/jar';
import { PACK_FORMATS } from '@mlf/core/packFormats';
import type { ModSummary } from '../lib/summary';

/** File，或整合包壓縮檔裡的一個項目（讀取時才解壓縮） */
export interface ReadableFile {
  readonly size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** 使用者選的檔案；path 為相對路徑，單獨選檔時就是檔名 */
export interface PickedFile {
  readonly path: string;
  readonly file: ReadableFile;
}

export interface ScannedJar {
  readonly fileName: string;
  /** 讀不出來時為 null */
  readonly identity: JarIdentity | null;
}

export interface MissingMod {
  readonly name: string;
  /** 平台上的模組頁；只有從整合包清單讀到的才有 */
  readonly url: string | null;
}

export interface ImportResult {
  /** 本站有翻譯，可以加入合併資源包 */
  readonly translated: readonly ModSummary[];
  /** 模組本身已有完整繁中 */
  readonly builtin: readonly ModSummary[];
  /** 本站還沒收錄。從模組檔讀到的都有文字；整合包清單看不出有沒有文字 */
  readonly missing: readonly MissingMod[];
  /** 整合包清單只有編號、本站找不到的數量；看不出名稱 */
  readonly unnamed: number;
  /** 沒有文字的模組數量，多半是其他模組要用的程式庫 */
  readonly noText: number;
  /** 讀不出來的檔名 */
  readonly unreadable: readonly string[];
}

const CONCURRENCY = 4;
const isJar = (path: string): boolean => /\.jar$/i.test(path);
const inModsFolder = (path: string): boolean => path.split('/').slice(0, -1).some((dir) => dir.toLowerCase() === 'mods');

/** 留下模組 jar。選到整個遊戲資料夾時只看 mods 資料夾，不讀 libraries、versions 裡的 jar */
export function pickJars(files: readonly PickedFile[]): PickedFile[] {
  const jars = files.filter((f) => isJar(f.path));
  const mods = jars.filter((f) => inModsFolder(f.path));
  return mods.length > 0 ? mods : jars;
}

function versionsInName(fileName: string): string[] {
  const numbers = new Set(fileName.match(/\d+(?:\.\d+)+/g) ?? []);
  return PACK_FORMATS.map((f) => f.mcVersion).filter((v) => numbers.has(v));
}

/** 從檔名推測遊戲版本：寫了版本的檔案裡，超過一半都是同一版才採用 */
export function guessGameVersion(fileNames: readonly string[]): string | null {
  const votes = fileNames.map(versionsInName).filter((v) => v.length > 0);
  return PACK_FORMATS.map((f) => f.mcVersion).find((v) => votes.filter((list) => list.includes(v)).length > votes.length / 2) ?? null;
}

async function scanOne({ path, file }: PickedFile): Promise<ScannedJar> {
  const fileName = path.split('/').at(-1) ?? path;
  try {
    const { identifyJar, MAX_JAR_BYTES } = await import('@mlf/core/jar');
    // 太大的檔案不讀進記憶體
    if (file.size > MAX_JAR_BYTES) return { fileName, identity: null };
    return { fileName, identity: await identifyJar(await file.arrayBuffer()) };
  } catch (err) {
    if (import.meta.env.DEV) console.error('identifyJar failed', fileName, err);
    return { fileName, identity: null };
  }
}

/** 逐一辨識 jar，同時只讀少數幾個，避免整個資料夾一起載入記憶體 */
export async function scanJars(jars: readonly PickedFile[], onProgress: (done: number) => void): Promise<ScannedJar[]> {
  const results = new Array<ScannedJar>(jars.length);
  const queue = jars.entries();
  let done = 0;
  const work = async () => {
    for (const [i, jar] of queue) {
      results[i] = await scanOne(jar);
      done += 1;
      onProgress(done);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, work));
  return results;
}

/** 先比對模組宣告的 ID；對不到再看語言檔的命名空間（有些模組在不同載入器的 ID 不同，命名空間相同） */
function findMods({ modIds, namespaces }: JarIdentity, catalog: ReadonlyMap<string, ModSummary>): ModSummary[] {
  const lookup = (ids: readonly string[]) => ids.flatMap((id) => catalog.get(id) ?? []);
  const declared = lookup(modIds);
  return declared.length > 0 ? declared : lookup(namespaces);
}

const byName = (a: { readonly name: string }, b: { readonly name: string }): number => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });

/** 依 key 去除重複（保留先出現的）並依名稱排序 */
function uniqueByName<T extends { readonly name: string }>(items: readonly T[], key: (item: T) => string): T[] {
  return [...new Map([...items].reverse().map((item) => [key(item), item])).values()].sort(byName);
}

export function matchMods(scanned: readonly ScannedJar[], mods: readonly ModSummary[]): ImportResult {
  const catalog = new Map(mods.map((m) => [m.modId, m]));
  const read = scanned.flatMap(({ fileName, identity }) => (identity ? [{ fileName, identity, found: findMods(identity, catalog) }] : []));
  const found = uniqueByName(read.flatMap((r) => r.found), (m) => m.modId);
  const unmatched = read.filter((r) => r.found.length === 0);
  const withText = unmatched.filter((r) => r.identity.namespaces.length > 0);
  return {
    translated: found.filter((m) => m.status !== 'builtin'),
    builtin: found.filter((m) => m.status === 'builtin'),
    missing: uniqueByName(withText.map((r) => ({ name: r.identity.name ?? r.fileName, url: null })), (m) => m.name),
    unnamed: 0,
    noText: unmatched.length - withText.length,
    unreadable: scanned.filter((s) => s.identity === null).map((s) => s.fileName),
  };
}

/** 合併兩份結果；同一個模組只列一次，前者優先 */
export function mergeResults(a: ImportResult, b: ImportResult): ImportResult {
  const id = (m: ModSummary) => m.modId;
  return {
    translated: uniqueByName([...a.translated, ...b.translated], id),
    builtin: uniqueByName([...a.builtin, ...b.builtin], id),
    missing: uniqueByName([...a.missing, ...b.missing], (m) => m.name.toLowerCase()),
    unnamed: a.unnamed + b.unnamed,
    noText: a.noText + b.noText,
    unreadable: [...a.unreadable, ...b.unreadable],
  };
}
