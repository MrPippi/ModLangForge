import { progressTagText, progressTier, TIER_CLASS } from '../lib/progress';
import { Icon } from './Icon';

interface TranslationTagProps {
  readonly translated: number;
  readonly total: number;
  readonly percent: number;
  readonly percentText?: (p: number) => string;
  readonly className?: string;
}

/** 翻譯進度小標籤：完整 / 七成以上 / 未滿七成 */
export function TranslationTag({ translated, total, percent, percentText, className = '' }: TranslationTagProps) {
  const tier = progressTier(translated, total, percent);
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${TIER_CLASS[tier]} ${className}`.trim()}>
      {tier === 'complete' && <Icon name="check" size={11} />}
      {progressTagText(translated, total, percent, percentText)}
    </span>
  );
}
