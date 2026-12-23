import { describe, expect, it } from 'vitest';
import { catalogModSchema } from '@mlf/core/catalog';
import { catalogModpackSchema } from '@mlf/core/modpack';
import { buildRevisions, modRevisions } from './buildRevisions';
import { hasNewTexts, revisionFor } from './revision';

const meta = (missing: Record<string, string[]> = {}) => catalogModSchema.parse({
  modId: 'demo', name: 'Demo', summary: 's', authors: ['a'], links: { modrinth: 'https://modrinth.com/mod/demo' },
  mcVersions: ['1.21.1', '1.20.1'], loaders: ['forge'], format: 'json',
  sourceVersions: ['1.21.1', '1.20.1'].map((mcVersion) => ({ mcVersion, loader: 'forge', missingKeys: missing[mcVersion] ?? [] })),
  translation: { status: 'partial', license: 'CC-BY-SA-4.0', source: { name: 'x', url: null } }, updatedAt: '2026-10-15',
});
const before = modRevisions({ meta: meta(), en: { a: 'A', b: 'B' }, zh: { a: '甲' } });

describe('modRevisions', () => {
  it('changes only when a translation changes', () => {
    expect(modRevisions({ meta: { ...meta(), updatedAt: '2026-12-01' }, en: { b: 'B!', a: 'A' }, zh: { b: '', a: '甲' } })).toEqual(before);
    expect(modRevisions({ meta: meta(), en: { a: 'A', b: 'B' }, zh: { a: '乙' } })).not.toEqual(before);
  });

  it('counts as new texts only for the Minecraft versions that use the new key', () => {
    const after = modRevisions({ meta: meta({ '1.20.1': ['c'] }), en: { a: 'A', b: 'B', c: 'C' }, zh: { a: '甲', c: '丙' } });
    expect(hasNewTexts(revisionFor(before, '1.20.1')!, revisionFor(after, '1.20.1'))).toBe(false);
    expect(hasNewTexts(revisionFor(before, '1.21.1')!, revisionFor(after, '1.21.1'))).toBe(true);
  });

  it('does not count keys that are only found to be unused', () => {
    const after = modRevisions({ meta: meta({ '1.20.1': ['a'] }), en: { a: 'A', b: 'B' }, zh: { a: '甲' } });
    expect(after['1.20.1']).toBeDefined();
    expect(hasNewTexts(revisionFor(before, '1.20.1')!, revisionFor(after, '1.20.1'))).toBe(false);
  });

  it('covers guide translations', () => {
    const guide = (text: string) => modRevisions({ meta: meta(), en: { a: 'A' }, zh: { a: '甲' }, guide: { files: {}, en: { g: 'G' }, zh: { g: text } } });
    expect(guide('一')).not.toEqual(guide('二'));
  });
});

describe('buildRevisions', () => {
  const pack = (zh: string) => ({
    meta: catalogModpackSchema.parse({
      id: 'p', name: 'P', summary: 's', authors: ['a'], links: { modrinth: 'https://modrinth.com/modpack/p' },
      source: { platform: 'modrinth', projectId: 'AbCd1234', version: '1', mcVersion: '1.20.1', loader: 'forge' }, mods: [],
      translation: { status: 'machine', license: 'CC-BY-SA-4.0', source: { name: 'x', url: null } }, updatedAt: '2026-10-17',
    }),
    included: [{ modId: 'demo', name: 'Demo', nameZh: null, percent: 50, builtin: false }, { modId: 'inside', name: 'Inside', nameZh: null, percent: 100, builtin: true }],
    kubejs: { kubejs: { en: { k: 'K' }, zh: { k: zh } } },
  });
  const revision = (own: string) => buildRevisions([], [pack(own)]).modpacks.p!;

  it('lists the mods of a modpack and changes when its own text changes', () => {
    expect(revision('齒輪')).toEqual({ own: expect.any(String), mods: ['demo'] });
    expect(revision('大齒輪').own).not.toBe(revision('齒輪').own);
  });
});
