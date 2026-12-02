import { LangParseError, parseJsonLang } from '../lang';
import { stripBom } from '../lang/types';
import { isValidNamespace } from '../modpack/schema';
import { type ArchiveContext, type ArchiveReadOptions, openContext, readText } from './archiveContext';
import { ModpackImportError } from './errors';
import { parseCurseManifest, parseMrpackIndex, type ParsedCurseManifest, type ParsedMrpack } from './manifest';
import { type QuestRead, readQuests } from './questArchive';

export type { ArchiveReadOptions } from './archiveContext';

/** 命名空間 → KubeJS 英文原文 */
export type KubejsEnglish = Readonly<Record<string, Readonly<Record<string, string>>>>;

export const MRPACK_INDEX = 'modrinth.index.json';
export const CURSE_MANIFEST = 'manifest.json';

/** 只讀 overrides/ 底下的 KubeJS 英文語言檔 */
const KUBEJS_LANG = /^overrides\/kubejs\/assets\/([^/]+)\/lang\/en_us\.json$/;

async function readJson(ctx: ArchiveContext, path: string): Promise<unknown> {
  const text = await readText(ctx, path);
  try {
    return JSON.parse(stripBom(text)) as unknown;
  } catch (err) {
    throw new ModpackImportError(`${path} JSON 解析失敗：${err instanceof Error ? err.message : String(err)}`);
  }
}

interface NamespaceRead {
  readonly ns: string;
  readonly entries: Readonly<Record<string, string>>;
  readonly notes: readonly string[];
}

async function readNamespace(ctx: ArchiveContext, ns: string, path: string): Promise<NamespaceRead> {
  const text = await readText(ctx, path);
  try {
    const { entries, warnings } = parseJsonLang(text);
    return { ns, entries, notes: warnings.map((w) => `KubeJS ${ns}：${w}`) };
  } catch (err) {
    if (err instanceof LangParseError) throw new ModpackImportError(`${path} 讀取失敗：${err.message}`);
    throw err;
  }
}

/** 壓縮檔內的反斜線路徑視同 /；命名空間不合法（含 . 與 ..）或沒有任何字串的檔案略過；非字串值略過；逐檔順序讀取以控制記憶體 */
async function readKubejs(ctx: ArchiveContext): Promise<{ kubejs: KubejsEnglish; notes: readonly string[] }> {
  const found = Object.keys(ctx.zip.files)
    .flatMap((path) => {
      const ns = KUBEJS_LANG.exec(path.replaceAll('\\', '/'))?.[1];
      return ns !== undefined && isValidNamespace(ns) ? [[ns, path] as const] : [];
    })
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const reads: NamespaceRead[] = [];
  for (const [ns, path] of found) {
    reads.push(await readNamespace(ctx, ns, path));
  }
  return {
    kubejs: Object.fromEntries(reads.filter((r) => Object.keys(r.entries).length > 0).map((r) => [r.ns, r.entries])),
    notes: reads.flatMap((r) => r.notes),
  };
}

/** overrides/mods 底下的 jar 不在清單裡（沒有平台專案 ID），列出讓維護者知道 */
const OVERRIDE_JAR = /^overrides\/mods\/(.+\.jar)$/i;

function overrideJarNotes(ctx: ArchiveContext): string[] {
  return Object.keys(ctx.zip.files)
    .flatMap((path) => OVERRIDE_JAR.exec(path.replaceAll('\\', '/'))?.[1] ?? [])
    .sort()
    .map((jar) => `整合包自帶模組檔 overrides/mods/${jar}，不在模組清單內`);
}

export async function readMrpack(
  bytes: Uint8Array,
  name: string,
  options?: ArchiveReadOptions,
): Promise<{ index: ParsedMrpack; kubejs: KubejsEnglish; ftbquests: QuestRead; notes: readonly string[] }> {
  const ctx = await openContext(bytes, name, options);
  const index = parseMrpackIndex(await readJson(ctx, MRPACK_INDEX));
  const { kubejs, notes } = await readKubejs(ctx);
  return { index, kubejs, ftbquests: await readQuests(ctx, index.mcVersion), notes: [...notes, ...overrideJarNotes(ctx)] };
}

export async function readCurseZip(
  bytes: Uint8Array,
  name: string,
  options?: ArchiveReadOptions,
): Promise<{ manifest: ParsedCurseManifest; kubejs: KubejsEnglish; ftbquests: QuestRead; notes: readonly string[] }> {
  const ctx = await openContext(bytes, name, options);
  const manifest = parseCurseManifest(await readJson(ctx, CURSE_MANIFEST));
  const { kubejs, notes } = await readKubejs(ctx);
  return { manifest, kubejs, ftbquests: await readQuests(ctx, manifest.mcVersion), notes: [...notes, ...overrideJarNotes(ctx)] };
}
