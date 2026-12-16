/**
 * 把模組的另一個版本加入翻譯來源：下載 jar、以聯集合併 en_us、更新 mod.json 的 sourceVersions。
 * 格式碼衝突的文字不併入，該版本的資源包不會提供這些文字的翻譯。
 * 用法：npm run add:version -- --mod <modId> --mc <mcVersion> --loader <forge|neoforge|fabric|quilt>
 */
import { parseArgs } from 'node:util';
import { LOADERS } from '@mlf/core/catalog';
import { redact } from '@mlf/core/modpackImport';
import { applyVersion, type KeyConflict, type Loader, pickBuildFor, trackingPlatform, validateAddVersionArgs } from '@mlf/core/pipeline';
import { fileIO } from './lib/addVersion';
import { listBuilds } from './lib/builds';
import { readCurseforgeKey } from './lib/curseforgeKey';

const USAGE = '用法：npm run add:version -- --mod <modId> --mc <mcVersion> --loader <forge|neoforge|fabric|quilt>';

function isLoader(value: string): value is Loader {
  return (LOADERS as readonly string[]).includes(value);
}

function reportConflicts(conflicts: readonly KeyConflict[]): void {
  for (const c of conflicts) {
    console.log(`${c.formatChanged ? '格式碼衝突' : '原文不同'}  ${c.key}\n  既有：${c.existing}\n  新版：${c.incoming}`);
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { mod: { type: 'string' }, mc: { type: 'string' }, loader: { type: 'string' } } });
  const { mod, mc, loader } = values;
  if (!mod || !mc || !loader || !isLoader(loader)) throw new Error(USAGE);
  const { meta } = await fileIO.readMod(mod);
  const argError = validateAddVersionArgs(meta, mc);
  if (argError) throw new Error(argError);
  const platform = trackingPlatform(meta.links);
  if (!platform) throw new Error(`${meta.modId} 的 mod.json 沒有 Modrinth 或 CurseForge 連結`);
  const source = await listBuilds(meta, readCurseforgeKey());
  if ('skip' in source) throw new Error(platform === 'curseforge' ? '需要 CURSEFORGE_API_KEY' : source.skip);
  const version = pickBuildFor(source.builds, mc, loader);
  if (!version) throw new Error(`${platform === 'modrinth' ? 'Modrinth' : 'CurseForge'} 上找不到 ${meta.modId} 的 ${mc} ${loader} 版本`);
  if (version.file.url === null) throw new Error(`${version.file.name}：作者不允許第三方下載`);
  const result = await applyVersion(fileIO, mod, { mcVersion: mc, loader, version }, new Date().toLocaleDateString('sv-SE'));
  if (result.kind === 'error') throw new Error(result.message);
  reportConflicts(result.conflicts);
  const skipped = result.conflicts.filter((c) => c.formatChanged).length;
  if (skipped > 0) console.warn(`有 ${skipped} 個 key 的格式碼與既有原文不同，這個版本不提供這些文字的翻譯`);
  for (const old of result.replaced) console.log(`已取代舊建置 ${old.modVersion ?? '（未記錄版本）'}（${old.mcVersion} ${old.loader}）`);
  console.log(`已加入 ${version.modVersion}（${mc} ${loader}）：新增 ${result.addedKeys} 個 key（沿用譯文 ${result.reusedKeys} 個）、${result.conflicts.length} 個原文差異`);
}

main().catch((err: unknown) => {
  console.error('add-source-version 執行失敗：', redact(err instanceof Error ? err.message : String(err), readCurseforgeKey()));
  process.exitCode = 1;
});
