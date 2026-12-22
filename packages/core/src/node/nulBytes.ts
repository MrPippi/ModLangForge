import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

const TEXT_EXTENSIONS = /\.(html|json|xml|txt|js|css|webmanifest)$/i;

/** 列出目錄內含有 NUL 字元的文字檔（相對路徑、以 / 分隔、已排序）；圖片與字型等二進位檔不檢查 */
export async function findNulBytes(dir: string): Promise<readonly string[]> {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  const files = entries.filter((e) => e.isFile() && TEXT_EXTENSIONS.test(e.name)).map((e) => join(e.parentPath, e.name));
  const hits = await Promise.all(files.map(async (file) => ((await readFile(file)).includes(0) ? file : null)));
  return hits
    .filter((file): file is string => file !== null)
    .map((file) => relative(dir, file).split(sep).join('/'))
    .sort();
}
