import type { APIRoute } from 'astro';
import { collectSharedTerms } from '@mlf/core/glossary';
import { getCatalog } from '../../../lib/data';
import { buildTermsBody } from '../../../lib/terms';

/** 多個模組共用的用語與各自的譯法；用語對照頁使用 */
export const GET: APIRoute = async () => {
  const mods = await getCatalog();
  const entries = mods.flatMap((m) => Object.entries(m.zh).flatMap(([key, target]) =>
    Object.hasOwn(m.en, key) ? [{ modId: m.meta.modId, key, source: m.en[key]!, target }] : []));
  const body = buildTermsBody(collectSharedTerms(entries), new Map(mods.map((m) => [m.meta.modId, m.meta.name])));
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
