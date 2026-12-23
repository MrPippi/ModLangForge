import { describe, expect, it } from 'vitest';
import { type BoardMod, buildReviewBoard } from './reviewBoard';

const mod = (modId: string, over: Partial<BoardMod> = {}): BoardMod => ({
  modId, name: modId, icon: null, status: 'machine', translated: 10, downloads: null, warnings: 0, ...over,
});
const downloads = (count: number) => ({ count, platform: 'modrinth' as const });

describe('buildReviewBoard', () => {
  it('counts every status', () => {
    const board = buildReviewBoard([mod('a'), mod('b', { status: 'partial' }), mod('c', { status: 'reviewed' }), mod('d')]);
    expect(board).toMatchObject({ total: 4, reviewed: 1, partial: 1, machine: 2 });
  });

  it('queues unfinished mods by downloads, then by name', () => {
    const board = buildReviewBoard([
      mod('small', { downloads: downloads(5) }), mod('unknown-b'), mod('unknown-a'),
      mod('big', { downloads: downloads(900), status: 'partial' }), mod('done', { downloads: downloads(9999), status: 'reviewed' }),
      mod('empty', { downloads: downloads(9999), translated: 0 }),
    ]);
    expect(board.queue.map((m) => m.modId)).toEqual(['big', 'small', 'unknown-a', 'unknown-b']);
  });
});
