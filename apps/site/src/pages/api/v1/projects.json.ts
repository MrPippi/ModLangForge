import type { APIRoute } from 'astro';
import { projectIndex } from '@mlf/core/modpack';
import { getBuiltinMods, getCatalog, projectIds } from '../../../lib/data';

/** 已收錄模組在各平台的 slug 與專案編號 → modId；Worker 判斷許願的模組是否已收錄，網站用來對照整合包清單 */
export const GET: APIRoute = async () => {
  const [mods, builtin] = await Promise.all([getCatalog(), getBuiltinMods()]);
  const all = [...mods.map((m) => m.meta), ...builtin];
  const body = { ...projectIndex(all), ...projectIds(all.map((m) => m.modId)) };
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
