import { PACK_FORMATS } from '@mlf/core/packFormats';
import type { ModSummary } from '../lib/summary';
import type { PackContents } from './readPackFile';
import { type ImportResult, guessGameVersion, matchMods, mergeResults, type MissingMod, type PickedFile, pickJars, scanJars } from './scanMods';
import { fetchSiteProjects, packModUrl, siteModId, type SiteProjects } from './siteProjects';

export interface ImportDeps {
  readonly loadCatalog: () => Promise<readonly ModSummary[]>;
  readonly loadProjects?: () => Promise<SiteProjects>;
  readonly onProgress: (done: number, total: number) => void;
}

export interface ImportOutcome {
  readonly result: ImportResult;
  /** pack：整合包指定的版本；guess：從模組檔名推測 */
  readonly version: { readonly value: string; readonly from: 'pack' | 'guess'; readonly supported: boolean } | null;
}

const isPack = ({ path }: PickedFile): boolean => !path.includes('/') && /\.(?:mrpack|zip)$/i.test(path);

/** 要處理的檔案：整合包檔（不看資料夾裡的壓縮檔）與模組 jar */
export function pickImportable(files: readonly PickedFile[]): { readonly packs: readonly PickedFile[]; readonly jars: readonly PickedFile[] } {
  return { packs: files.filter(isPack), jars: pickJars(files) };
}

function matchPack({ mods, curseforgeIds }: PackContents, projects: SiteProjects, catalog: readonly ModSummary[]): ImportResult {
  const byId = new Map(catalog.map((m) => [m.modId, m]));
  const rows = mods.map((mod) => ({ mod, found: byId.get(siteModId(mod, projects) ?? '') }));
  const byNumber = curseforgeIds.map((id) => byId.get(projects.curseforgeIds.get(id) ?? ''));
  const found = [...rows.map((r) => r.found), ...byNumber].flatMap((m) => m ?? []);
  const missing = rows.flatMap((r): MissingMod[] => (r.found ? [] : [{ name: r.mod.name, url: packModUrl(r.mod) }]));
  return {
    translated: found.filter((m) => m.status !== 'builtin'),
    builtin: found.filter((m) => m.status === 'builtin'),
    missing, unnamed: byNumber.filter((m) => m === undefined).length, noText: 0, unreadable: [],
  };
}

function gameVersion(packs: readonly PackContents[], jarNames: readonly string[]): ImportOutcome['version'] {
  const declared = packs.find((p) => p.mcVersion !== null)?.mcVersion;
  if (declared) return { value: declared, from: 'pack', supported: PACK_FORMATS.some((f) => f.mcVersion === declared) };
  const guess = guessGameVersion(jarNames);
  return guess === null ? null : { value: guess, from: 'guess', supported: true };
}

/** 讀取選到的整合包與模組檔並對照本站目錄；整合包讀不出來時丟出 PackFileError */
export async function importFiles(files: readonly PickedFile[], { loadCatalog, loadProjects = () => fetchSiteProjects(), onProgress }: ImportDeps): Promise<ImportOutcome> {
  const { packs, jars } = pickImportable(files);
  const noProjects: SiteProjects = { modrinth: new Map(), curseforge: new Map(), curseforgeIds: new Map() };
  const readPacks = async (): Promise<PackContents[]> => {
    if (packs.length === 0) return [];
    const { readPackFile } = await import('./readPackFile');
    return Promise.all(packs.map((p) => readPackFile(p.file as File)));
  };
  // 先讀整合包：檔案有問題時不必等目錄下載
  const contents = await readPacks();
  const allJars = [...jars, ...contents.flatMap((p) => p.jars)];
  const total = packs.length + allJars.length;
  onProgress(packs.length, total);
  const [catalog, projects, scanned] = await Promise.all([
    loadCatalog(),
    contents.some((p) => p.mods.length + p.curseforgeIds.length > 0) ? loadProjects() : noProjects,
    scanJars(allJars, (done) => onProgress(packs.length + done, total)),
  ]);
  return {
    result: contents.map((p) => matchPack(p, projects, catalog)).reduceRight((rest, pack) => mergeResults(pack, rest), matchMods(scanned, catalog)),
    version: gameVersion(contents, scanned.map((s) => s.fileName)),
  };
}
