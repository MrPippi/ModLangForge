import type { SharedTerm } from '@mlf/core/glossary';
import { findTerms } from '@mlf/core/glossary';

export interface TermsBody {
  readonly version: 1;
  /** 出現在 terms 裡的模組名稱 */
  readonly mods: Readonly<Record<string, string>>;
  readonly terms: readonly SharedTerm[];
}

export function buildTermsBody(terms: readonly SharedTerm[], names: ReadonlyMap<string, string>): TermsBody {
  const used = [...new Set(terms.flatMap((t) => t.variants.flatMap((v) => v.modIds)))].sort();
  return { version: 1, mods: Object.fromEntries(used.map((id) => [id, names.get(id) ?? id])), terms };
}

/** 貼上整句時，太短的字（on、up…）多半不是想查的用語 */
const MIN_CONTAINED_LENGTH = 3;

/** 完全相同的排最前面，其次是開頭相同，其餘維持原順序 */
function rank(term: SharedTerm, query: string): number {
  const texts = [term.en.toLowerCase(), ...term.variants.map((v) => v.zh)];
  if (texts.includes(query)) return 0;
  return texts.some((x) => x.startsWith(query)) ? 1 : 2;
}

/** 以英文或中文搜尋用語；查不到而且是一句英文時，改列出句子裡出現的用語 */
export function searchTerms(terms: readonly SharedTerm[], rawQuery: string): readonly SharedTerm[] {
  const query = rawQuery.trim().toLowerCase();
  if (query === '') return terms;
  const hits = terms.filter((t) => t.en.toLowerCase().includes(query) || t.variants.some((v) => v.zh.toLowerCase().includes(query)));
  if (hits.length > 0 || !/\s/.test(query)) return [...hits].sort((a, b) => rank(a, query) - rank(b, query));
  const byName = new Map(terms.filter((t) => t.en.length >= MIN_CONTAINED_LENGTH).map((t) => [t.en, t]));
  const contained = findTerms(query, [...byName.keys()].map((en) => ({ en, zh: en, level: 'warning' as const })));
  return contained.flatMap((c) => byName.get(c.en) ?? []);
}
