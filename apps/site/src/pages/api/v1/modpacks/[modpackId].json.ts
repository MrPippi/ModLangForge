import type { APIRoute, GetStaticPaths } from 'astro';
import { getModpacks, getRevisions } from '../../../../lib/data';
import { type SiteModpack, toModpackApiBody } from '../../../../lib/modpacks';

export const getStaticPaths = (async () => {
  const [packs, revisions] = await Promise.all([getModpacks(), getRevisions()]);
  return packs.map((pack) => ({ params: { modpackId: pack.meta.id }, props: { pack, revision: revisions.modpacks[pack.meta.id]?.own ?? '' } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute<{ pack: SiteModpack; revision: string }> = ({ props }) =>
  new Response(JSON.stringify(toModpackApiBody(props.pack, props.revision)), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
