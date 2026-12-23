import type { MineEntry } from './mine';

export interface SharedVariant {
  readonly zh: string;
  /** 採用這個譯法的模組（排序、不重複） */
  readonly modIds: readonly string[];
}

export interface SharedTerm {
  /** 最常見的大小寫寫法 */
  readonly en: string;
  readonly modCount: number;
  /** 使用的模組越多越前面 */
  readonly variants: readonly SharedVariant[];
}

const MAX_WORDS = 4;
const MAX_LENGTH = 40;
/** 含格式碼、標點或換行的多半是句子，不是用語 */
const NOT_A_TERM = /[%§$\n{}<>:.!?]/;
const LATIN_WORD = /[A-Za-z]{2}/;
const HAN = /\p{Script=Han}/u;

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function isTerm(en: string, zh: string): boolean {
  return en.length <= MAX_LENGTH && en.split(/\s+/).length <= MAX_WORDS && !NOT_A_TERM.test(en) && LATIN_WORD.test(en) && HAN.test(zh);
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

function mostCommon(values: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort(([a, x], [b, y]) => y - x || byText(a, b))[0]![0];
}

function toTerm(entries: readonly { readonly en: string; readonly zh: string; readonly modId: string }[]): SharedTerm {
  const byZh = new Map<string, string[]>();
  for (const e of entries) push(byZh, e.zh, e.modId);
  return {
    en: mostCommon(entries.map((e) => e.en)),
    modCount: new Set(entries.map((e) => e.modId)).size,
    variants: [...byZh]
      .map(([zh, ids]) => ({ zh, modIds: [...new Set(ids)].sort(byText) }))
      .sort((a, b) => b.modIds.length - a.modIds.length || byText(a.zh, b.zh)),
  };
}

/** 整理多個模組共用的短用語與各自的譯法；依使用的模組數排序，結果與輸入順序無關 */
export function collectSharedTerms(entries: readonly MineEntry[], minMods = 2): SharedTerm[] {
  const groups = new Map<string, { en: string; zh: string; modId: string }[]>();
  for (const { source, target, modId } of entries) {
    const [en, zh] = [source.trim(), target.trim()];
    if (isTerm(en, zh)) push(groups, en.toLowerCase(), { en, zh, modId });
  }
  return [...groups.values()]
    .map(toTerm)
    .filter((t) => t.modCount >= minMods)
    .sort((a, b) => b.modCount - a.modCount || byText(a.en.toLowerCase(), b.en.toLowerCase()));
}
