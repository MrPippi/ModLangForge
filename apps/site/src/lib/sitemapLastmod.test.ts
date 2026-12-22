// @vitest-environment node
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { modLastmod, modUpdatedDates } from './sitemapLastmod';

describe('sitemap lastmod', () => {
  const dates = new Map([['jei', '2026-01-02']]);

  it('returns the date only for mod pages that have one', () => {
    expect(modLastmod('https://example.com/mods/jei/', dates)).toBe('2026-01-02');
    expect(modLastmod('https://example.com/mods/', dates)).toBeNull();
    expect(modLastmod('https://example.com/mods/unknown/', dates)).toBeNull();
    expect(modLastmod('https://example.com/about/', dates)).toBeNull();
  });

  it('reads translated and built-in mods from the data directory', () => {
    const all = modUpdatedDates(resolve(process.cwd(), '../../data'));
    expect(all.get('create')).toMatch(/^\d{4}-\d{2}-\d{2}/);
    expect(all.get('appleskin')).toMatch(/^\d{4}-\d{2}-\d{2}/);
  });
});
