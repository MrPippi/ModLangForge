import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { GUIDE_ZH_FILE, validateGuideData, validateGuideFiles } from '../catalog/validateGuide';
import type { ModIssue } from '../catalog/validateMod';
import type { GlossaryTerm } from '../glossary/schema';
import { flatten } from '../patchouli/flatten';
import type { GuideFiles } from '../types';
import { isMissing, parseJsonText } from './fsErrors';

/** 原樣手冊檔所在的子資料夾 */
export const GUIDE_DIR = 'patchouli';

export interface LoadedGuide {
  readonly files: GuideFiles;
  /** 由 files 即時攤平的英文原文 */
  readonly en: Readonly<Record<string, string>>;
  readonly zh: Readonly<Record<string, string>>;
}

export interface GuideLoad {
  readonly guide?: LoadedGuide;
  readonly issues: readonly ModIssue[];
}

/** 讀取失敗時轉成可顯示的 error，避免單一模組的檔案問題讓整個載入流程中斷 */
function readFailure(file: ModIssue['file'], err: unknown): ModIssue {
  const reason = err instanceof Error ? err.message : String(err);
  return { level: 'error', file, message: `無法讀取：${reason}` };
}

type Listed = { readonly ok: true; readonly paths: string[] | null } | { readonly ok: false; readonly issue: ModIssue };

/** 列出 root 底下所有檔案（以 / 分隔的相對路徑，排序）；資料夾不存在時 paths 為 null */
async function listFiles(root: string): Promise<Listed> {
  try {
    const entries = await readdir(root, { recursive: true, withFileTypes: true });
    const paths = entries
      .filter((e) => e.isFile())
      .map((e) => relative(root, join(e.parentPath, e.name)).split(sep).join('/'))
      .sort();
    return { ok: true, paths };
  } catch (err) {
    return isMissing(err) ? { ok: true, paths: null } : { ok: false, issue: readFailure(`patchouli/`, err) };
  }
}

type ZhRead = { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly issue: ModIssue };

async function readZh(dir: string): Promise<ZhRead | null> {
  let text: string;
  try {
    text = await readFile(join(dir, GUIDE_ZH_FILE), 'utf8');
  } catch (err) {
    return isMissing(err) ? null : { ok: false, issue: readFailure(GUIDE_ZH_FILE, err) };
  }
  const parsed = parseJsonText(text);
  return parsed.ok ? parsed : { ok: false, issue: { level: 'error', file: GUIDE_ZH_FILE, message: `JSON 解析失敗：${parsed.reason}` } };
}

type FilesRead = { readonly ok: true; readonly files: GuideFiles } | { readonly ok: false; readonly issues: ModIssue[] };

async function readFiles(root: string, list: readonly string[]): Promise<FilesRead> {
  const results = await Promise.all(list.map(async (p) => {
    try {
      return { ok: true as const, path: p, text: await readFile(join(root, ...p.split('/')), 'utf8') };
    } catch (err) {
      return { ok: false as const, issue: readFailure(`patchouli/${p}`, err) };
    }
  }));
  const issues = results.flatMap((r) => (r.ok ? [] : [r.issue]));
  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, files: Object.fromEntries(results.flatMap((r) => (r.ok ? [[r.path, r.text]] : []))) };
}

/** 讀取模組資料夾的 patchouli/** 與 patchouli_zh_tw.json；兩者皆不存在時沒有手冊。讀取或解析失敗一律回報為 error，不會拋出 */
export async function loadGuide(dir: string, terms: readonly GlossaryTerm[]): Promise<GuideLoad> {
  const root = join(dir, GUIDE_DIR);
  const [listed, zh] = await Promise.all([listFiles(root), readZh(dir)]);
  if (!listed.ok) return { issues: [listed.issue, ...(zh && !zh.ok ? [zh.issue] : [])] };
  const list = listed.paths ?? [];
  if (list.length === 0 && zh === null) return { issues: [] };
  const read = await readFiles(root, list);
  if (!read.ok) return { issues: [...read.issues, ...(zh && !zh.ok ? [zh.issue] : [])] };
  // 譯文檔壞掉時仍檢查原樣檔，一次回報所有問題
  if (zh !== null && !zh.ok) return { issues: [zh.issue, ...validateGuideFiles(read.files)] };
  const zhValue = zh?.value ?? {};
  const issues = validateGuideData(read.files, zhValue, terms);
  if (issues.some((i) => i.level === 'error')) return { issues };
  const { source, order } = flatten(read.files);
  if (order.length === 0) return { issues };
  return { guide: { files: read.files, en: source, zh: zhValue as Record<string, string> }, issues };
}
