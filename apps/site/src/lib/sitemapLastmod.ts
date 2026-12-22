import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** astro.config 建置 sitemap 時使用：只讀 updatedAt，完整驗證由頁面建置負責 */
function readUpdatedAt(file: string): string | null {
  if (!existsSync(file)) return null;
  const { updatedAt } = JSON.parse(readFileSync(file, 'utf8')) as { updatedAt?: unknown };
  return typeof updatedAt === 'string' ? updatedAt : null;
}

function listDir(dir: string): readonly string[] {
  return existsSync(dir) ? readdirSync(dir) : [];
}

/** modId → updatedAt，涵蓋一般與內建繁中模組 */
export function modUpdatedDates(dataDir: string): ReadonlyMap<string, string> {
  const translated = listDir(join(dataDir, 'mods')).map((id) => [id, join(dataDir, 'mods', id, 'mod.json')] as const);
  const builtin = listDir(join(dataDir, 'builtin-mods'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => [f.slice(0, -'.json'.length), join(dataDir, 'builtin-mods', f)] as const);
  return new Map([...translated, ...builtin].flatMap(([id, file]) => {
    const date = readUpdatedAt(file);
    return date === null ? [] : [[id, date] as const];
  }));
}

/** `/mods/<id>/` 頁面的 lastmod；其他頁面回傳 null */
export function modLastmod(pageUrl: string, dates: ReadonlyMap<string, string>): string | null {
  const id = /^\/mods\/([^/]+)\/?$/.exec(new URL(pageUrl).pathname)?.[1];
  return id === undefined ? null : (dates.get(decodeURIComponent(id)) ?? null);
}
