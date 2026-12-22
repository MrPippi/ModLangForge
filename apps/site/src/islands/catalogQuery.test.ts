import { describe, expect, it } from 'vitest';
import { parseCatalogQuery, withCatalogQuery } from './catalogQuery';
import { NO_FILTER } from './filterMods';

describe('catalog query', () => {
  it('round-trips every filter', () => {
    const filter = { loaders: ['fabric', 'forge'], version: '1.20.1', statuses: ['reviewed', 'builtin'], query: '機械 動力', guideOnly: true };
    const search = withCatalogQuery('', { filter, sort: 'downloads' });
    expect(parseCatalogQuery(search)).toEqual({ filter, sort: 'downloads' });
  });

  it('writes nothing for the defaults', () => {
    expect(withCatalogQuery('', { filter: NO_FILTER, sort: 'name' })).toBe('');
    expect(withCatalogQuery('?q=jei&sort=updated', { filter: NO_FILTER, sort: 'name' })).toBe('');
    expect(parseCatalogQuery('')).toEqual({ filter: NO_FILTER, sort: 'name' });
  });

  it('keeps parameters it does not own', () => {
    expect(withCatalogQuery('?ref=x&q=old', { filter: { ...NO_FILTER, query: 'new' }, sort: 'name' })).toBe('?ref=x&q=new');
  });

  it('drops invalid and repeated values', () => {
    expect(parseCatalogQuery('?loader=forge&loader=forge&loader=evil&version=9.9&status=nope&sort=bad&guide=2')).toEqual({
      filter: { ...NO_FILTER, loaders: ['forge'] }, sort: 'name',
    });
    expect(parseCatalogQuery(`?q=${'a'.repeat(500)}`).filter.query).toHaveLength(100);
  });
});
