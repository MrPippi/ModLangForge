export const REQUEST_PLATFORMS = ['modrinth', 'curseforge'] as const;
export type RequestPlatform = (typeof REQUEST_PLATFORMS)[number];

export const REQUEST_STATUSES = ['open', 'hidden'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

/** 許願與投票的限制 */
export const REQUEST_LIMITS = { maxUrl: 300, createPerHour: 20, votesPerHour: 120, listSize: 200, adminListSize: 500 } as const;

/** 平台上的一個模組；slug 一律小寫，用來比對是否為同一個 */
export interface ProjectRef {
  readonly platform: RequestPlatform;
  readonly slug: string;
}

export interface ParsedProject extends ProjectRef {
  /** 網址上的原文；Modrinth 的網址也能用專案 ID，而 ID 有分大小寫 */
  readonly original: string;
}

/** 本站已收錄的模組：各平台的 slug → modId */
export type ProjectIndex = Readonly<Record<RequestPlatform, Readonly<Record<string, string>>>>;

const HOSTS: Readonly<Record<string, { readonly platform: RequestPlatform; readonly path: RegExp }>> = {
  'modrinth.com': { platform: 'modrinth', path: /^\/mod\/([\w!@$().+,"\-'`]{3,64})(?:\/|$)/ },
  'curseforge.com': { platform: 'curseforge', path: /^\/minecraft\/mc-mods\/([a-z0-9][a-z0-9_-]{0,99})(?:\/|$)/i },
};

/** 解析玩家貼上的模組頁網址；可省略 https://，也接受版本、檔案等子頁面。不是模組頁時回傳 null */
export function parseProjectUrl(raw: string): ParsedProject | null {
  const text = raw.trim();
  if (text === '' || text.length > REQUEST_LIMITS.maxUrl) return null;
  const href = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  if (!URL.canParse(href)) return null;
  const url = new URL(href);
  const key = url.hostname.replace(/^www\./, '');
  const host = Object.hasOwn(HOSTS, key) ? HOSTS[key] : undefined;
  const slug = host?.path.exec(url.pathname)?.[1];
  return host && slug ? { platform: host.platform, slug: slug.toLowerCase(), original: slug } : null;
}

/** 已收錄時回傳本站的 modId */
export function coveredBy(index: ProjectIndex, { platform, slug }: ProjectRef): string | null {
  const known = index[platform];
  return Object.hasOwn(known, slug) ? known[slug] ?? null : null;
}
