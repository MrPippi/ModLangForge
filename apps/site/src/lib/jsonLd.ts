import { SITE_NAME } from './config';

export type JsonLd = Readonly<Record<string, unknown>>;

export interface Crumb {
  readonly name: string;
  readonly path: string;
}

/** 放進 `<script>` 前把 `<` 跳脫，資料裡的 `</script>` 才不會提早結束標籤 */
export function serializeJsonLd(data: JsonLd): string {
  return JSON.stringify(data).replaceAll('<', '\\u003c');
}

/** 與頁面上看得到的麵包屑一致 */
export function breadcrumbJsonLd(site: URL | string, crumbs: readonly Crumb[]): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: new URL(c.path, site).href })),
  };
}

export function websiteJsonLd(site: URL | string): JsonLd {
  return { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, url: new URL('/', site).href, inLanguage: 'zh-Hant-TW' };
}
