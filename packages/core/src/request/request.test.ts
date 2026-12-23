import { describe, expect, it } from 'vitest';
import { coveredBy, parseProjectUrl } from './index';

describe('parseProjectUrl', () => {
  it.each([
    ['https://modrinth.com/mod/Sodium', { platform: 'modrinth', slug: 'sodium', original: 'Sodium' }],
    ['  modrinth.com/mod/sodium/versions?g=1.21#x ', { platform: 'modrinth', slug: 'sodium', original: 'sodium' }],
    ['https://www.curseforge.com/minecraft/mc-mods/jei', { platform: 'curseforge', slug: 'jei', original: 'jei' }],
    ['http://curseforge.com/minecraft/mc-mods/JEI/files/123', { platform: 'curseforge', slug: 'jei', original: 'JEI' }],
  ])('reads %s', (url, expected) => {
    expect(parseProjectUrl(url)).toEqual(expected);
  });

  it.each([
    '', 'sodium', 'https://modrinth.com/modpack/fabulously-optimized', 'https://modrinth.com/mod/', 'https://evil.test/mod/sodium',
    'https://modrinth.com.evil.test/mod/sodium', 'https://www.curseforge.com/minecraft/modpacks/rlcraft', 'javascript:alert(1)',
    'https://modrinth.com/mod/a%2Fb%2Fc', `https://modrinth.com/mod/${'a'.repeat(400)}`, 'https://constructor/mod/abc',
  ])('rejects %s', (url) => {
    expect(parseProjectUrl(url)).toBeNull();
  });
});

describe('coveredBy', () => {
  it('matches the same platform only and ignores inherited names', () => {
    const index = { modrinth: { sodium: 'sodium-id' }, curseforge: {} };
    expect(coveredBy(index, { platform: 'modrinth', slug: 'sodium' })).toBe('sodium-id');
    expect(coveredBy(index, { platform: 'curseforge', slug: 'sodium' })).toBeNull();
    expect(coveredBy(index, { platform: 'modrinth', slug: 'constructor' })).toBeNull();
  });
});
