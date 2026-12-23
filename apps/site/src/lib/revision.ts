export const REVISIONS_API = '/api/v1/revisions.json';

/** 全部譯文的指紋；沒有另外列出的 Minecraft 版本，用到的譯文就是全部 */
export const ALL_TEXTS = '*';

/** 一個模組的譯文指紋：`*` 是全部譯文，其餘是只用到一部分譯文的 Minecraft 版本 */
export type ModRevisions = Readonly<Record<string, string>>;

export interface ModpackRevision {
  /** 整合包自己的文字 */
  readonly own: string;
  /** 資源包收錄的模組 */
  readonly mods: readonly string[];
}

/** /api/v1/revisions.json：譯文內容的指紋，用來判斷下載過的資源包是否有新翻譯 */
export interface RevisionsBody {
  readonly version: 1;
  readonly mods: Readonly<Record<string, ModRevisions>>;
  readonly modpacks: Readonly<Record<string, ModpackRevision>>;
}

/** 某個 Minecraft 版本下載當時的指紋 */
export interface Revision {
  readonly all: string;
  readonly used: string;
}

export function revisionFor(revisions: ModRevisions | undefined, mcVersion: string): Revision | null {
  const all = revisions?.[ALL_TEXTS];
  return all === undefined ? null : { all, used: revisions?.[mcVersion] ?? all };
}

/**
 * 兩個指紋都變了才算有新翻譯。
 * 只有 all 變：改的是其他 Minecraft 版本的文字。
 * 只有 used 變：譯文沒改，只是查出這個版本用不到某些文字而不再放進資源包，玩家看不出差別。
 */
export function hasNewTexts(before: Revision, now: Revision | null): boolean {
  return now !== null && now.all !== before.all && now.used !== before.used;
}
