import { beforeEach, describe, expect, it, vi } from 'vitest';
import { catalogModpackSchema } from '@mlf/core/modpack';
import { toSiteModpack } from './modpacks';

const metaOf = (id: string, name: string) => catalogModpackSchema.parse({
  id, name, summary: '簡介', authors: ['a'], links: { modrinth: `https://modrinth.com/modpack/${id}` },
  source: { platform: 'modrinth', projectId: 'AbCd1234', version: '1.0.0', mcVersion: '1.20.1', loader: 'forge' }, mods: [],
  translation: { status: 'machine', license: 'CC-BY-SA-4.0', source: { name: 'x', url: null } }, updatedAt: '2026-10-17',
});
const packs = [
  toSiteModpack({ meta: metaOf('zeta-pack', 'Zeta Pack'), kubejs: { kubejs: { en: { a: 'A' }, zh: {} } } }, [], []),
  toSiteModpack({ meta: metaOf('alpha-pack', 'alpha Pack'), kubejs: {} }, [], []),
];

vi.mock('./data', () => ({ getModpacks: async () => packs, getRevisions: async () => ({ version: 1, mods: {}, modpacks: {} }) }));

const call = (route: (ctx: never) => unknown, props: unknown = {}) => (route as (ctx: unknown) => Promise<Response> | Response)({ props });

beforeEach(() => {
  vi.resetModules();
});

describe('GET /api/v1/modpacks/index.json', () => {
  it('lists summaries sorted by name with version and timestamp', async () => {
    const { GET } = await import('../pages/api/v1/modpacks/index.json');
    const res = await call(GET);
    expect(res.headers.get('Content-Type')).toBe('application/json; charset=utf-8');
    const body = await res.json() as { version: number; generatedAt: string; modpacks: { id: string }[] };
    expect(body.version).toBe(1);
    expect(Number.isNaN(Date.parse(body.generatedAt))).toBe(false);
    expect(body.modpacks.map((p) => p.id)).toEqual(['alpha-pack', 'zeta-pack']);
  });
});

describe('GET /api/v1/modpacks/<id>.json', () => {
  it('has one static path per modpack', async () => {
    const { getStaticPaths } = await import('../pages/api/v1/modpacks/[modpackId].json');
    const paths = await (getStaticPaths as () => Promise<{ params: { modpackId: string } }[]>)();
    expect(paths.map((p) => p.params.modpackId)).toEqual(['zeta-pack', 'alpha-pack']);
  });

  it('serves the modpack payload with KubeJS texts', async () => {
    const { GET } = await import('../pages/api/v1/modpacks/[modpackId].json');
    const res = await call(GET, { pack: packs[0], revision: 'r1' });
    const body = await res.json() as { version: number; revision: string; meta: { id: string }; kubejs: Record<string, unknown> };
    expect(body.version).toBe(1);
    expect(body.meta.id).toBe('zeta-pack');
    expect(body.revision).toBe('r1');
    expect(body.kubejs).toEqual({ kubejs: { en_us: { a: 'A' }, zh_tw: {} } });
  });
});
