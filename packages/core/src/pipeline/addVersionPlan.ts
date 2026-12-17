import type { CatalogMod, SourceVersion } from '../catalog/schema';
import { PACK_FORMATS } from '../export/packFormats';
import type { DetectedMod } from '../types';
import { addSourceVersion, findKeyConflicts, type KeyConflict, type SourceRef, withSourceVersions } from './addSourceVersion';
import { JSON_LANG_MIN_PACK_FORMAT } from './modrinth';

export interface AddVersionPlan {
  readonly meta: CatalogMod;
  readonly en: Readonly<Record<string, string>>;
  readonly addedKeys: readonly string[];
  /** 原文不同的 key；formatChanged 者不算這個建置擁有的 key */
  readonly conflicts: readonly KeyConflict[];
  readonly replaced: readonly SourceVersion[];
}

/** 在下載 jar 之前檢查參數；回傳錯誤訊息，合法時回傳 null */
export function validateAddVersionArgs(meta: Pick<CatalogMod, 'format'>, mcVersion: string): string | null {
  if (meta.format !== 'json') return '此模組使用 .lang 語言檔，add:version 只支援 JSON 語言檔';
  const pack = PACK_FORMATS.find((f) => f.mcVersion === mcVersion);
  if (!pack) return `不支援的 Minecraft 版本：${mcVersion}`;
  if (pack.packFormat < JSON_LANG_MIN_PACK_FORMAT) return `JSON 語言檔需要 Minecraft 1.13 以上：${mcVersion}`;
  return null;
}

/** 只接受與 modId 相同的 JSON 命名空間；不退回其他命名空間，避免誤併內嵌函式庫的語言檔 */
export function selectNamespace(mods: readonly DetectedMod[], modId: string): DetectedMod | undefined {
  // 只有手冊、沒有英文語言檔的命名空間（readJar 為了顯示略過原因而列出）沒有可追蹤的 key
  return mods.find((m) => m.modId === modId && m.format === 'json' && m.order.length > 0);
}

/**
 * 決定要寫入的內容。同一個 key 只能有一份原文：格式碼改變的 key 若沿用既有譯文，參數會錯位，
 * 因此記為這個建置不需要的 key（missingKeys），資源包不放，遊戲會用模組自己的文字；其餘 key 照常併入。
 */
export function planAddVersion(
  meta: CatalogMod,
  en: Readonly<Record<string, string>>,
  ref: SourceRef,
  incoming: Readonly<Record<string, string>>,
  today: string,
): AddVersionPlan {
  const conflicts = findKeyConflicts(en, incoming);
  const skipped = new Set(conflicts.filter((c) => c.formatChanged).map((c) => c.key));
  const compatible = Object.fromEntries(Object.entries(incoming).filter(([key]) => !skipped.has(key)));
  const result = addSourceVersion({ en, sourceVersions: meta.sourceVersions }, ref, compatible);
  return {
    meta: withSourceVersions(meta, result.sourceVersions, today),
    en: result.en,
    addedKeys: result.addedKeys,
    conflicts,
    replaced: result.replaced,
  };
}
