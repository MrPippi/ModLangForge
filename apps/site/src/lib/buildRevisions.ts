import { createHash } from 'node:crypto';
import { keysNotNeededFor } from '@mlf/core/catalog';
import type { LoadedMod } from '@mlf/core/node';
import type { SiteModpack } from './modpacks';
import { ALL_TEXTS, type ModpackRevision, type ModRevisions, type RevisionsBody } from './revision';

const HASH_LENGTH = 12;

type Texts = Readonly<Record<string, string>>;
type ModTexts = Pick<LoadedMod, 'meta' | 'en' | 'zh' | 'guide'>;
type ModpackTexts = Pick<SiteModpack, 'meta' | 'included' | 'kubejs'>;

function hash(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, HASH_LENGTH);
}

/** 會寫進資源包的譯文：英文檔有的 key、已翻譯；排序後與檔案內的順序無關 */
function translated(en: Texts, zh: Texts): (readonly [string, string])[] {
  return Object.entries(zh).filter(([key, text]) => text !== '' && Object.hasOwn(en, key)).sort(([a], [b]) => (a < b ? -1 : 1));
}

/**
 * 全部譯文與每個 Minecraft 版本用到的譯文各算一個指紋：版本用不到的 key 不會進資源包，那些 key 有變動時不該提醒玩家。
 * 只看譯文，其他資料（例如新支援的模組版本）改變不影響。
 */
export function modRevisions({ meta, en, zh, guide }: ModTexts): ModRevisions {
  const lang = translated(en, zh);
  const guideTexts = guide ? translated(guide.en, guide.zh) : [];
  const versions = [...new Set(meta.sourceVersions.map((v) => v.mcVersion))].flatMap((mcVersion) => {
    const skip = keysNotNeededFor(meta, mcVersion);
    const used = lang.filter(([key]) => !skip.has(key));
    return used.length === lang.length ? [] : [[mcVersion, hash([used, guideTexts])] as const];
  });
  return Object.fromEntries([[ALL_TEXTS, hash([lang, guideTexts])], ...versions]);
}

export function modpackRevision({ included, kubejs }: ModpackTexts): ModpackRevision {
  const own = Object.entries(kubejs).map(([ns, texts]) => [ns, translated(texts.en, texts.zh)] as const).sort(([a], [b]) => (a < b ? -1 : 1));
  return { own: hash(own), mods: included.filter((m) => !m.builtin).map((m) => m.modId) };
}

export function buildRevisions(mods: readonly ModTexts[], modpacks: readonly ModpackTexts[]): RevisionsBody {
  return {
    version: 1,
    mods: Object.fromEntries(mods.map((m) => [m.meta.modId, modRevisions(m)])),
    modpacks: Object.fromEntries(modpacks.map((p) => [p.meta.id, modpackRevision(p)])),
  };
}
