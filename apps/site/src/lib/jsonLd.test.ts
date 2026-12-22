import { describe, expect, it } from 'vitest';
import { breadcrumbJsonLd, serializeJsonLd, websiteJsonLd } from './jsonLd';

describe('jsonLd', () => {
  it('builds a breadcrumb list with absolute URLs in order', () => {
    expect(breadcrumbJsonLd('https://example.com', [{ name: '模組目錄', path: '/mods/' }, { name: 'JEI', path: '/mods/jei/' }])).toMatchObject({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { position: 1, name: '模組目錄', item: 'https://example.com/mods/' },
        { position: 2, name: 'JEI', item: 'https://example.com/mods/jei/' },
      ],
    });
  });

  it('describes the website', () => {
    expect(websiteJsonLd('https://example.com')).toMatchObject({ '@type': 'WebSite', url: 'https://example.com/' });
  });

  it('escapes < so data cannot close the script tag', () => {
    const out = serializeJsonLd({ name: '</script><b>' });
    expect(out).not.toContain('<');
    expect(JSON.parse(out)).toEqual({ name: '</script><b>' });
  });
});
