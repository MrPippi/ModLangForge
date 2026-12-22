import type { APIRoute, GetStaticPaths } from 'astro';
import { getCatalog, getRevisions, type SiteMod } from '../../../../lib/data';
import { toModApiBody } from '../../../../lib/modPayload';
import type { ModRevisions } from '../../../../lib/revision';

export const getStaticPaths = (async () => {
  const [catalog, revisions] = await Promise.all([getCatalog(), getRevisions()]);
  return catalog.map((mod) => ({ params: { modId: mod.meta.modId }, props: { mod, revisions: revisions.mods[mod.meta.modId] ?? {} } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute<{ mod: SiteMod; revisions: ModRevisions }> = ({ props }) =>
  new Response(JSON.stringify(toModApiBody(props.mod, props.revisions)), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
