import type { CSSProperties } from 'react';
import { t } from '../i18n/zh-TW';
import { cappedPercent, progressTier } from '../lib/progress';
import { Icon } from './Icon';

interface ProgressRingProps {
  readonly translated: number;
  readonly total: number;
  readonly percent: number;
  readonly className?: string;
}

/** 翻譯完成度圓環：完整翻譯顯示勾號，其餘顯示百分比（未完整時最多 99%） */
export function ProgressRing({ translated, total, percent, className = '' }: ProgressRingProps) {
  const complete = progressTier(translated, total, percent) === 'complete';
  const shown = Math.max(0, Math.min(100, complete ? 100 : cappedPercent(percent)));
  const label = complete ? t.common.complete.replace('✓ ', '') : `${shown}%`;
  return (
    <span role="img" aria-label={`${t.common.progressLabel} ${label}`} className={`relative inline-grid size-11 shrink-0 place-items-center ${className}`.trim()}>
      <span aria-hidden="true" className="ring-progress absolute inset-0 rounded-full" style={{ '--p': shown } as CSSProperties} />
      <span aria-hidden="true" className="relative text-[11px] font-bold tabular-nums">
        {complete ? <Icon name="check" size={14} className="text-primary" /> : `${shown}%`}
      </span>
    </span>
  );
}
