import JSZip from 'jszip';
import type { DetectedMod, LangFormat } from '../types';
import { LangParseError, parseLangText } from '../lang';
import { findBooks, listBookNames, SKIP_REASONS } from '../patchouli/findBooks';
import { JarError, MAX_JAR_BYTES, MAX_UNCOMPRESSED_BYTES } from './errors';
import { findLangFiles, type LangFileRef } from './findLangFiles';
import { type ModMeta, readModMetadata } from './metadata';

type Locale = 'en_us' | 'zh_tw' | 'zh_cn';
const LOCALES: readonly Locale[] = ['en_us', 'zh_tw', 'zh_cn'];

interface ReadContext {
  readonly zip: JSZip;
  readonly jarName: string;
  readonly paths: readonly string[];
  totalBytes: number;
}

async function loadZip(data: Uint8Array, jarName: string): Promise<JSZip> {
  if (data.byteLength > MAX_JAR_BYTES) {
    throw new JarError('too-large', `${jarName} exceeds ${MAX_JAR_BYTES} bytes`);
  }
  try {
    return await JSZip.loadAsync(data);
  } catch (err) {
    throw new JarError('not-zip', err instanceof Error ? err.message : String(err));
  }
}

/** 讀取 jar 內的文字檔並累計解壓縮後大小（語言檔與手冊共用上限） */
async function readText(ctx: ReadContext, path: string): Promise<string> {
  const file = ctx.zip.file(path);
  if (!file) throw new JarError('parse', 'file vanished', path);
  const text = await file.async('string');
  ctx.totalBytes += text.length;
  if (ctx.totalBytes > MAX_UNCOMPRESSED_BYTES) {
    throw new JarError('too-large', `${ctx.jarName} uncompressed content too large`);
  }
  return text;
}

async function readLang(ctx: ReadContext, ref: LangFileRef): Promise<{ entries: Record<string, string>; order: string[] }> {
  const text = await readText(ctx, ref.path);
  try {
    const parsed = parseLangText(text, ref.format);
    return { entries: { ...parsed.entries }, order: [...parsed.order] };
  } catch (err) {
    const reason = err instanceof LangParseError ? err.message : String(err);
    throw new JarError('parse', reason, ref.path);
  }
}

function pickRef(refs: readonly LangFileRef[], locale: Locale, format: LangFormat): LangFileRef | undefined {
  return refs.find((r) => r.locale === locale && r.format === format) ?? refs.find((r) => r.locale === locale);
}

/** 沒有 en_us 語言檔的命名空間：語言檔無法翻譯，但若有手冊要明確標示略過，不能靜默丟棄 */
async function noEnglishGuideOnly(ctx: ReadContext, namespace: string, meta: readonly ModMeta[]): Promise<DetectedMod | null> {
  const books = listBookNames(namespace, ctx.paths);
  if (books.length === 0) return null;
  const info = meta.find((m) => m.modId === namespace);
  return {
    modId: namespace,
    name: info?.name ?? namespace,
    version: info?.version ?? 'unknown',
    jarName: ctx.jarName,
    format: 'json',
    source: {},
    order: [],
    guide: { files: {}, skipped: books.map((book) => ({ book, reason: SKIP_REASONS.noLang })) },
  };
}

async function buildDetected(ctx: ReadContext, namespace: string, refs: readonly LangFileRef[], meta: readonly ModMeta[]): Promise<DetectedMod | null> {
  const enRefs = refs.filter((r) => r.locale === 'en_us');
  if (enRefs.length === 0) return noEnglishGuideOnly(ctx, namespace, meta);
  const format: LangFormat = enRefs.some((r) => r.format === 'json') ? 'json' : 'lang';
  const [en, tw, cn] = await Promise.all(
    LOCALES.map((loc) => {
      const ref = pickRef(refs, loc, format);
      return ref ? readLang(ctx, ref) : Promise.resolve(undefined);
    }),
  );
  if (!en) return null;
  const guide = await findBooks(namespace, ctx.paths, (path) => readText(ctx, path));
  const info = meta.find((m) => m.modId === namespace);
  return {
    modId: namespace,
    name: info?.name ?? namespace,
    version: info?.version ?? 'unknown',
    jarName: ctx.jarName,
    format,
    source: en.entries,
    order: en.order,
    ...(tw ? { zhTw: tw.entries } : {}),
    ...(cn ? { zhCn: cn.entries } : {}),
    ...(guide ? { guide } : {}),
  };
}

/** 讀取 jar，回傳其中每個含 en_us 語言檔的命名空間（含該命名空間的 Patchouli 手冊） */
export async function readJar(data: Uint8Array, jarName: string): Promise<DetectedMod[]> {
  const zip = await loadZip(data, jarName);
  const paths = Object.values(zip.files).filter((f) => !f.dir).map((f) => f.name);
  const refs = findLangFiles(paths);
  const namespaces = [...new Set(refs.map((r) => r.namespace))];
  const meta = await readModMetadata(zip);
  const ctx: ReadContext = { zip, jarName, paths, totalBytes: 0 };
  const mods: DetectedMod[] = [];
  for (const ns of namespaces) {
    const mod = await buildDetected(ctx, ns, refs.filter((r) => r.namespace === ns), meta);
    if (mod) mods.push(mod);
  }
  if (mods.length === 0) throw new JarError('no-lang', `${jarName} has no en_us lang file`);
  return mods;
}
