import { describe, expect, it } from 'vitest';
import { isExampleModpack, withoutExampleModpacks } from './example';

describe('isExampleModpack', () => {
  it('matches ids that start with example-', () => {
    expect(isExampleModpack('example-pack')).toBe(true);
    expect(isExampleModpack('vanilla-perfected')).toBe(false);
    expect(isExampleModpack('my-example-pack')).toBe(false);
  });
});

describe('withoutExampleModpacks', () => {
  const packs = [{ meta: { id: 'example-pack' } }, { meta: { id: 'vanilla-perfected' } }, { meta: { id: 'example-quests' } }];

  it('drops example packs by default', () => {
    expect(withoutExampleModpacks(packs, false).map((p) => p.meta.id)).toEqual(['vanilla-perfected']);
  });

  it('keeps them when asked, for tests', () => {
    expect(withoutExampleModpacks(packs, true)).toBe(packs);
  });
});
