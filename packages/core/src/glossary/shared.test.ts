import { describe, expect, it } from 'vitest';
import { collectSharedTerms } from './shared';

const entry = (modId: string, source: string, target: string) => ({ modId, key: `${modId}.${source}`, source, target });

describe('collectSharedTerms', () => {
  it('groups a term across mods, most used translation first', () => {
    const terms = collectSharedTerms([
      entry('c', 'Copper Ingot', '銅錠'), entry('a', 'Copper Ingot', '銅錠'), entry('a', 'copper ingot ', '銅錠'),
      entry('b', 'Copper Ingot', '銅塊'), entry('a', 'Range', '範圍'), entry('b', 'range', '範圍'),
    ]);
    expect(terms).toEqual([
      { en: 'Copper Ingot', modCount: 3, variants: [{ zh: '銅錠', modIds: ['a', 'c'] }, { zh: '銅塊', modIds: ['b'] }] },
      { en: 'Range', modCount: 2, variants: [{ zh: '範圍', modIds: ['a', 'b'] }] },
    ]);
  });

  it('skips terms of a single mod, sentences, format codes and untranslated text', () => {
    const both = (source: string, target: string) => [entry('a', source, target), entry('b', source, target)];
    expect(collectSharedTerms([
      entry('a', 'Only Here', '只有這裡'), entry('a', 'Only Here', '只在這裡'),
      ...both('Click to open the menu', '點擊開啟選單'), ...both('Done.', '完成。'), ...both('%s Items', '%s 個物品'),
      ...both('JEI', 'JEI'), ...both('X', '叉'), ...both('Empty', ''),
    ])).toEqual([]);
  });
});
