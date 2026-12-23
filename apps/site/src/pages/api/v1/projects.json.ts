import type { APIRoute } from 'astro';
import { projectIndex } from '@mlf/core/modpack';
import { getBuiltinMods, getCatalog } from '../../../lib/data';

/** 已收錄模組在各平台的 slug → modId；Worker 用來判斷許願的模組是否已收錄 */
export const GET: APIRoute = async () => {
  const [mods, builtin] = await Promise.all([getCatalog(), getBuiltinMods()]);
  const body = projectIndex([...mods.map((m) => m.meta), ...builtin]);
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
