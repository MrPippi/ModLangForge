import type { Dirent } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BUILTIN_DIR, builtinModSchema, type BuiltinMod } from '../catalog/builtinSchema';
import { isMissing, parseJsonText } from './fsErrors';
import type { DataIssue } from './loadData';

export interface BuiltinLoadResult {
  readonly mods: readonly BuiltinMod[];
  readonly issues: readonly DataIssue[];
}

const EXT = '.json';

function issue(modId: string, message: string): DataIssue {
  return { level: 'error', file: 'builtin.json', modId, message };
}

/** 檔名與 JSON 裡的 modId 不同時的錯誤；schema 不通過時也檢查，一次列出所有問題 */
function fileNameIssues(modId: string, value: unknown): DataIssue[] {
  const raw = typeof value === 'object' && value !== null ? (value as { modId?: unknown }).modId : undefined;
  if (typeof raw !== 'string' || raw === modId) return [];
  return [issue(modId, `檔名須與 modId 相同：檔名「${modId}」、modId「${raw}」`)];
}

async function loadOne(dir: string, fileName: string): Promise<{ mod?: BuiltinMod; issues: DataIssue[] }> {
  const modId = fileName.slice(0, -EXT.length);
  const text = await readFile(join(dir, fileName), 'utf8');
  const json = parseJsonText(text);
  if (!json.ok) return { issues: [issue(modId, `JSON 解析失敗：${json.reason}`)] };
  const nameIssues = fileNameIssues(modId, json.value);
  const parsed = builtinModSchema.safeParse(json.value);
  const schemaIssues = parsed.success ? [] : parsed.error.issues.map((i) => issue(modId, `${i.path.join('.') || '(root)'}：${i.message}`));
  const issues = [...nameIssues, ...schemaIssues];
  return parsed.success && issues.length === 0 ? { mod: parsed.data, issues } : { issues };
}

const isEntryFile = (e: Dirent): boolean => e.isFile() && e.name.endsWith(EXT);

/** 讀取 `<dataDir>/builtin-mods/*.json`；有 error 的條目不會出現在 mods 中；資料夾不存在視為空；其他檔案回報 error */
export async function loadAllBuiltinMods(dataDir: string): Promise<BuiltinLoadResult> {
  const dir = join(dataDir, BUILTIN_DIR);
  let entries: Dirent[];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (err) {
    if (isMissing(err)) return { mods: [], issues: [] };
    throw err;
  }
  const names = entries.filter(isEntryFile).map((e) => e.name).sort();
  const stray = entries.filter((e) => !isEntryFile(e)).map((e) => e.name).sort()
    .map((name) => issue(name, `${BUILTIN_DIR} 只能放 <modId>.json 檔：${name}`));
  const results = await Promise.all(names.map((name) => loadOne(dir, name)));
  return {
    mods: results.flatMap((r) => (r.mod ? [r.mod] : [])),
    issues: [...stray, ...results.flatMap((r) => r.issues)],
  };
}
