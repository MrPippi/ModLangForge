import type { SourceVersion } from '../catalog/schema';
import type { ApplyResult } from './applyVersion';
import type { Loader, TrackTarget } from './trackPlan';

export interface TrackEntry {
  readonly modId: string;
  readonly target: TrackTarget;
  readonly result: ApplyResult;
}

/** 內建繁中條目重新檢查的結果 */
export interface BuiltinRecheckEntry {
  readonly modId: string;
  /** complete：仍然完整，更新檢查版本；incomplete：改為一般模組；error：檢查失敗 */
  readonly kind: 'complete' | 'incomplete' | 'error';
  /** 檢查的建置，例如「26.1 NeoForge 1.2.3」 */
  readonly build: string;
  /** incomplete：內建缺少、需要本站翻譯的 key 數；error：錯誤訊息 */
  readonly detail?: string | number;
}

export interface TrackReport {
  readonly entries: readonly TrackEntry[];
  readonly skipped: readonly { readonly modId: string; readonly reason: string }[];
  readonly deferred: number;
  /** 還沒讀到 jar、先當成需要全部 key 的組合數（見 withUnreadRows） */
  readonly unread?: number;
  readonly builtin?: readonly BuiltinRecheckEntry[];
}

const LOADER_NAMES: Readonly<Record<Loader, string>> = { forge: 'Forge', neoforge: 'NeoForge', fabric: 'Fabric', quilt: 'Quilt' };

const combo = (t: TrackTarget): string => `${t.mcVersion} ${LOADER_NAMES[t.loader]}`;
/** 更新時舊列只有在它的 key 都另有來源時才會被取代；否則新舊兩列並存，摘要要說清楚，不能寫成「舊 → 新」 */
function versionCell(t: TrackTarget, replaced: readonly SourceVersion[]): string {
  if (t.kind === 'add') return `${t.version.modVersion}（新增）`;
  if (replaced.some((r) => r.modVersion === t.previous)) return `${t.previous ?? '（未記錄）'} → ${t.version.modVersion}`;
  const kept = t.previous === undefined ? '未記錄版本的舊列' : ` ${t.previous}`;
  return `${t.version.modVersion}（新增一列，保留${kept}：部分 key 只在舊版）`;
}

export function hasWrites(report: TrackReport): boolean {
  return report.entries.some((e) => e.result.kind === 'written') || (report.builtin ?? []).some((b) => b.kind !== 'error');
}

function builtinLines(entries: readonly BuiltinRecheckEntry[]): string[] {
  return entries.map((b) => {
    if (b.kind === 'complete') return `- ${b.modId}：${b.build} 的內建繁中仍然完整，已更新檢查版本`;
    if (b.kind === 'incomplete') return `- ${b.modId}：${b.build} 的內建繁中缺少 ${String(b.detail)} 個 key，已改為一般模組，需要補翻譯`;
    return `- ${b.modId}：${b.build} 檢查失敗：${String(b.detail)}`;
  });
}

function section(title: string, lines: readonly string[]): string[] {
  return lines.length === 0 ? [] : [`## ${title}`, '', ...lines, ''];
}

/** 各模組新增、尚未翻譯的 key 數（扣除沿用既有譯文者，依首次出現順序） */
function pendingTranslation(written: readonly { readonly modId: string; readonly added: number; readonly reused: number }[]): string[] {
  const totals = written.reduce((acc, w) => {
    const pending = w.added - w.reused;
    return pending > 0 ? new Map(acc).set(w.modId, (acc.get(w.modId) ?? 0) + pending) : acc;
  }, new Map<string, number>());
  return [...totals].map(([modId, added]) => `- ${modId}：${added} 個新 key`);
}

export function renderTrackSummary(report: TrackReport): string {
  const written = report.entries.flatMap((e) => (e.result.kind === 'written' ? [{ ...e, added: e.result.addedKeys, reused: e.result.reusedKeys, replaced: e.result.replaced }] : []));
  const conflicts = report.entries.flatMap((e) => {
    const keys = e.result.kind === 'written' ? e.result.conflicts.filter((c) => c.formatChanged).map((c) => c.key) : [];
    return keys.length > 0 ? [{ ...e, keys }] : [];
  });
  const errors = report.entries.flatMap((e) => (e.result.kind === 'error' ? [{ ...e, message: e.result.message }] : []));
  const counts = [
    `- 更新已收錄組合：${written.filter((w) => w.target.kind === 'update').length} 組`,
    `- 新增組合：${written.filter((w) => w.target.kind === 'add').length} 組`,
    `- 新增英文 key：${written.reduce((sum, w) => sum + w.added, 0)} 個（其中 ${written.reduce((sum, w) => sum + w.reused, 0)} 個英文與既有 key 相同，已沿用譯文）`,
    `- 有格式碼衝突：${conflicts.length} 組${conflicts.length > 0 ? '（只略過衝突的文字）' : ''}`,
    `- 錯誤：${errors.length} 組`,
    `- 超過上限、留到下次：${report.deferred} 組`,
    ...(report.unread ? [`- 尚未讀到 jar、先當成需要全部文字：${report.unread} 組`] : []),
  ];
  return [
    '## 摘要', '', ...counts, '',
    ...section('已寫入', written.length === 0 ? [] : ['| 模組 | 組合 | 版本 | 新增 key | 沿用譯文 |', '|---|---|---|---|---|',
      ...written.map((w) => `| ${w.modId} | ${combo(w.target)} | ${versionCell(w.target, w.replaced)} | ${w.added} | ${w.reused} |`)]),
    ...section('需要補翻譯', pendingTranslation(written)),
    ...section('校對狀態調降', [...new Set(report.entries.flatMap((e) => (e.result.kind === 'written' && e.result.statusDowngraded ? [e.modId] : [])))]
      .map((modId) => `- ${modId}：已校對 → 部分校對（新 key 尚未翻譯或沿用的譯文未經人工確認）`)),
    ...section('內建繁中條目重新檢查', builtinLines(report.builtin ?? [])),
    ...section('格式碼衝突（這些文字在該版本不提供翻譯，其餘照常寫入）', conflicts.map((c) => `- ${c.modId} ${combo(c.target)} ${c.target.version.modVersion}：${c.keys.map((k) => `\`${k}\``).join('、')}`)),
    ...section('錯誤', errors.map((e) => `- ${e.modId} ${combo(e.target)} ${e.target.version.modVersion}：${e.message}`)),
    ...section('略過的模組', report.skipped.map((s) => `- ${s.modId}：${s.reason}`)),
  ].join('\n');
}
