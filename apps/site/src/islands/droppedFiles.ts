import type { PickedFile } from './scanMods';

/** 一次 readEntries 只回傳一部分（Chrome 為 100 筆），要讀到空陣列為止 */
async function readAll(dir: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = dir.createReader();
  const all: FileSystemEntry[] = [];
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (batch.length === 0) return all;
    all.push(...batch);
  }
}

const JAR = /\.jar$/i;
/** 整合包檔只看直接拖進來的，不找資料夾裡的壓縮檔 */
const JAR_OR_PACK = /\.(?:jar|mrpack|zip)$/i;

async function filesIn(entry: FileSystemEntry, wanted: RegExp): Promise<PickedFile[]> {
  if (entry.isFile) {
    if (!wanted.test(entry.name)) return [];
    const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
    return [{ path: entry.fullPath.replace(/^\//, ''), file }];
  }
  const children = await readAll(entry as FileSystemDirectoryEntry);
  // 拖進整個遊戲資料夾時只看 mods，不必走訪存檔與資源
  const mods = children.find((c) => c.isDirectory && c.name.toLowerCase() === 'mods');
  return (await Promise.all((mods ? [mods] : children).map((c) => filesIn(c, JAR)))).flat();
}

/** 讀出拖放的模組與整合包檔，資料夾會往下找。項目必須在 drop 事件當下同步取得，所以要直接在事件處理函式裡呼叫 */
export async function droppedFiles(data: DataTransfer): Promise<PickedFile[]> {
  const entries = Array.from(data.items ?? []).flatMap((item) => item.webkitGetAsEntry?.() ?? []);
  if (entries.length === 0) return Array.from(data.files).map((file) => ({ path: file.name, file }));
  return (await Promise.all(entries.map((e) => filesIn(e, JAR_OR_PACK)))).flat();
}
