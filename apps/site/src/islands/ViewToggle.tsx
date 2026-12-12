import { t } from '../i18n/zh-TW';
import type { ViewMode } from './useViewMode';

const MODES: readonly ViewMode[] = ['card', 'list'];

/** 卡片／條列切換鈕 */
export function ViewToggle({ mode, onChange }: { readonly mode: ViewMode; readonly onChange: (mode: ViewMode) => void }) {
  return (
    <div role="group" aria-label={t.mods.view.label} className="inline-flex overflow-hidden rounded-lg border border-line-strong bg-surface">
      {MODES.map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={mode === m}
          onClick={() => onChange(m)}
          className={`min-h-11 cursor-pointer px-3.5 text-sm transition-colors ${
            mode === m ? 'bg-primary-soft font-medium text-link' : 'text-fg hover:bg-surface-2'
          }`}
        >
          {t.mods.view[m]}
        </button>
      ))}
    </div>
  );
}
