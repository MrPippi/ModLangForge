/** data/modpacks 中以此開頭的整合包是測試用範例資料（見 data/README.md），不對應真實整合包 */
export const EXAMPLE_ID_PREFIX = 'example-';

export function isExampleModpack(id: string): boolean {
  return id.startsWith(EXAMPLE_ID_PREFIX);
}

/** 正式網站不顯示範例整合包；E2E 測試建置時以 includeExamples 保留 */
export function withoutExampleModpacks<T extends { readonly meta: { readonly id: string } }>(packs: readonly T[], includeExamples: boolean): readonly T[] {
  return includeExamples ? packs : packs.filter((p) => !isExampleModpack(p.meta.id));
}
