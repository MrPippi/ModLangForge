import { unzip, type ZipEntry } from 'unzipit';
import { z } from 'zod';
import { parseProjectUrl, type RequestPlatform } from '@mlf/core/request';
import { PackFileError } from './packFileError';
import { type PickedFile, pickJars } from './scanMods';

/** 整合包清單上的一個模組 */
export interface PackMod {
  /** 顯示用名稱；Modrinth 的清單沒有名稱，由檔名推測 */
  readonly name: string;
  readonly platform: RequestPlatform | null;
  /** Modrinth 為專案 ID（分大小寫），CurseForge 為 slug（小寫）；不是從這兩個平台下載時為 null */
  readonly key: string | null;
}

export interface PackContents {
  /** 整合包指定的遊戲版本；清單沒有寫時為 null */
  readonly mcVersion: string | null;
  readonly mods: readonly PackMod[];
  /** 沒有名稱清單時的 CurseForge 專案編號；看不出名稱，也可能包含材質包 */
  readonly curseforgeIds: readonly string[];
  /** 直接附在整合包裡的模組檔；用到時才解壓縮 */
  readonly jars: readonly PickedFile[];
}

/** 清單檔的大小上限；正常的清單不到 1 MB */
const MAX_LIST_BYTES = 10 * 1024 * 1024;
const MODRINTH_CDN = /^https:\/\/cdn\.modrinth\.com\/data\/([A-Za-z0-9]+)\/versions\//;

const mrpackSchema = z.object({
  files: z.array(z.object({ path: z.string(), downloads: z.array(z.string()) })),
  dependencies: z.object({ minecraft: z.string().optional() }),
});
const curseSchema = z.object({
  manifestType: z.literal('minecraftModpack'),
  minecraft: z.object({ version: z.string() }),
  files: z.array(z.object({ projectID: z.number() })),
});

/** 從檔名推測模組名稱：去掉版本之後的部分與載入器名稱 */
export function nameFromFile(path: string): string {
  const base = (path.split('/').at(-1) ?? path).replace(/\.jar$/i, '');
  const name = base
    .replace(/^[[(][^\])]*[\])]\s*/, '')
    .replace(/[-_+ .]+(?:mc|v)?\d.*$/i, '')
    .replace(/(?:[-_+ ](?:fabric|forge|neoforge|quilt|mc))+$/i, '')
    .replace(/[_ ]+/g, ' ')
    .trim();
  return name || base;
}

function modrinthMods(files: z.infer<typeof mrpackSchema>['files']): PackMod[] {
  return files
    .filter((f) => /^mods\/.+\.jar$/i.test(f.path.replaceAll('\\', '/')))
    .map((f) => {
      const key = f.downloads.map((url) => MODRINTH_CDN.exec(url)?.[1]).find((id) => id !== undefined) ?? null;
      return { name: nameFromFile(f.path), platform: key === null ? null : 'modrinth', key };
    });
}

/** modlist.html 的每個連結文字是「名稱 (by 作者)」；材質包與光影的連結不是模組頁，會略過 */
function curseforgeMods(html: string): PackMod[] {
  // DOMParser 產生的文件不會執行指令碼，也不會載入圖片
  const links = [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('a[href]')];
  return links.flatMap((a) => {
    const ref = parseProjectUrl(a.getAttribute('href') ?? '');
    if (ref?.platform !== 'curseforge') return [];
    const name = (a.textContent ?? '').replace(/\s*\(by [^()]*(?:\([^()]*\)[^()]*)*\)\s*$/, '').trim();
    return [{ name: name || ref.slug, platform: ref.platform, key: ref.slug }];
  });
}

async function readList(entry: ZipEntry): Promise<string> {
  if (entry.size > MAX_LIST_BYTES) throw new PackFileError();
  return (await entry.text()).replace(/^\uFEFF/, '');
}

async function readEntries(entries: Readonly<Record<string, ZipEntry>>): Promise<PackContents> {
  const jars = pickJars(Object.values(entries).filter((e) => !e.isDirectory).map((file) => ({ path: file.name.replaceAll('\\', '/'), file })));
  const mrpack = entries['modrinth.index.json'];
  if (mrpack) {
    const index = mrpackSchema.parse(JSON.parse(await readList(mrpack)));
    return { mcVersion: index.dependencies.minecraft ?? null, mods: modrinthMods(index.files), curseforgeIds: [], jars };
  }
  const curse = entries['manifest.json'];
  if (curse) {
    const manifest = curseSchema.parse(JSON.parse(await readList(curse)));
    const list = entries['modlist.html'];
    return {
      mcVersion: manifest.minecraft.version,
      mods: list ? curseforgeMods(await readList(list)) : [],
      curseforgeIds: list ? [] : manifest.files.map((f) => String(f.projectID)),
      jars,
    };
  }
  // 其他啟動器匯出的壓縮檔沒有清單，但會直接附上模組檔
  if (jars.length === 0) throw new PackFileError();
  return { mcVersion: null, mods: [], curseforgeIds: [], jars };
}

/** 讀取整合包檔案（.mrpack 或 CurseForge 的 .zip）；只讀目錄與清單，不把整個檔案載入記憶體 */
export async function readPackFile(file: Blob): Promise<PackContents> {
  try {
    return await readEntries((await unzip(file)).entries);
  } catch (err) {
    throw err instanceof PackFileError ? err : new PackFileError({ cause: err });
  }
}
