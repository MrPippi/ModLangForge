import { resolveRepo } from './siteMeta';

/** GitHub repo（owner/name），由建置時的環境變數 PUBLIC_REPO 設定 */
export const REPO = resolveRepo(import.meta.env.PUBLIC_REPO);
export const SITE_NAME = 'ModLangForge 繁中模組翻譯站';
export const SITE_SHORT_NAME = 'ModLangForge';

/** Cloudflare Turnstile site key；預設為官方測試金鑰（永遠通過），正式部署需以 PUBLIC_TURNSTILE_SITE_KEY 覆寫 */
export const TURNSTILE_SITE_KEY = import.meta.env.PUBLIC_TURNSTILE_SITE_KEY ?? '1x00000000000000000000AA';

/** 用語對照頁；query 可以是一個用語或整句原文 */
export function glossaryUrl(query = ''): string {
  return query === '' ? '/glossary/' : `/glossary/?q=${encodeURIComponent([...query].slice(0, 300).join(''))}#shared-title`;
}

/** 許願頁。知道模組頁網址時直接帶入表單；只有名稱時會帶出到平台搜尋的連結 */
export function requestsUrl(name = '', projectUrl: string | null = null): string {
  if (projectUrl !== null) return `/requests/?url=${encodeURIComponent(projectUrl)}`;
  return name === '' ? '/requests/' : `/requests/?q=${encodeURIComponent(name)}`;
}

export function modUrl(modId: string): string {
  return `/mods/${encodeURIComponent(modId)}/`;
}

/** 一般 API 請求的逾時；超過視為連線失敗，讓按鈕不會一直停在處理中 */
export const API_TIMEOUT_MS = 15_000;
/** 模組資料（含手冊）較大，整合包下載又會同時抓很多個，給比較長的時間 */
export const DATA_TIMEOUT_MS = 60_000;
/** 發佈要等伺服器寫入 GitHub，比一般請求久 */
export const PUBLISH_TIMEOUT_MS = 60_000;

export function modApiUrl(modId: string): string {
  return `/api/v1/mods/${encodeURIComponent(modId)}.json`;
}

export const MODPACK_INDEX_API = '/api/v1/modpacks/index.json';

export function modpackUrl(id: string): string {
  return `/modpacks/${encodeURIComponent(id)}/`;
}

export function modpackApiUrl(id: string): string {
  return `/api/v1/modpacks/${encodeURIComponent(id)}.json`;
}

export function githubModpackRequestUrl(): string {
  const title = encodeURIComponent('[整合包需求] ');
  return `https://github.com/${REPO}/issues/new?title=${title}&labels=request`;
}

/** Minecraft 頭像服務（依 UUID）；CSP img-src 需同步放行（apps/site/public/_headers） */
export const AVATAR_ORIGIN = 'https://mc-heads.net';

export function avatarUrl(uuid: string, size: number): string {
  return `${AVATAR_ORIGIN}/avatar/${encodeURIComponent(uuid)}/${size}`;
}

export function contributorUrl(id: number): string {
  return `/contributors/${id}/`;
}

export function contributorsUrl(modId?: string): string {
  return modId ? `/contributors/?mod=${encodeURIComponent(modId)}` : '/contributors/';
}
