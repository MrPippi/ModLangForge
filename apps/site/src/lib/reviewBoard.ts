import type { SiteMod } from './data';
import type { ModSummary } from './summary';

/** 看板直接列出的模組數；其餘到模組目錄用篩選看 */
export const BOARD_SIZE = 30;

export interface BoardMod extends Pick<ModSummary, 'modId' | 'name' | 'icon' | 'status' | 'translated' | 'downloads'> {
  /** 特殊符號可能有誤的譯文數 */
  readonly warnings: number;
}

export interface ReviewBoard {
  readonly total: number;
  readonly reviewed: number;
  readonly partial: number;
  readonly machine: number;
  /** 還沒校對完的模組，越多人下載的越前面 */
  readonly queue: readonly BoardMod[];
}

export function toBoardMod({ stats }: Pick<SiteMod, 'stats'>, summary: ModSummary): BoardMod {
  const { modId, name, icon, status, translated, downloads } = summary;
  return { modId, name, icon, status, translated, downloads, warnings: stats.warnings };
}

export function buildReviewBoard(mods: readonly BoardMod[]): ReviewBoard {
  const count = (status: BoardMod['status']) => mods.filter((m) => m.status === status).length;
  const queue = mods
    .filter((m) => m.status !== 'reviewed' && m.translated > 0)
    .sort((a, b) => (b.downloads?.count ?? 0) - (a.downloads?.count ?? 0) || a.name.localeCompare(b.name));
  return { total: mods.length, reviewed: count('reviewed'), partial: count('partial'), machine: count('machine'), queue };
}
