import type { APIRoute } from 'astro';
import { getRevisions } from '../../../lib/data';

export const GET: APIRoute = async () =>
  new Response(JSON.stringify(await getRevisions()), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
