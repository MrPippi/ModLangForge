import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadProjectsFromAssets } from './projects';
import { testEnv } from './testEnv';

const envWith = (res: () => Response) => testEnv({ ASSETS: { fetch: async () => res() } as unknown as Fetcher });
afterEach(() => vi.restoreAllMocks());

describe('loadProjectsFromAssets', () => {
  it('reads the slug index', async () => {
    const index = { modrinth: { sodium: 'sodium' }, curseforge: {} };
    expect(await loadProjectsFromAssets(envWith(() => Response.json(index)))).toEqual(index);
  });

  it.each([['missing', () => new Response('', { status: 404 })], ['broken', () => new Response('{oops')], ['wrong shape', () => Response.json({ modrinth: [] })]])(
    'treats a %s file as nothing covered', async (_name, res) => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      expect(await loadProjectsFromAssets(envWith(res))).toEqual({ modrinth: {}, curseforge: {} });
      expect(log).toHaveBeenCalledOnce();
    },
  );
});

it('routes the request API through the Worker and configures Modrinth', () => {
  const config = readFileSync(fileURLToPath(new URL('../../../wrangler.jsonc', import.meta.url).href), 'utf8');
  for (const text of ['"/api/v1/requests"', '"/api/v1/requests/*"', '"MODRINTH_API_BASE"']) expect(config).toContain(text);
});
