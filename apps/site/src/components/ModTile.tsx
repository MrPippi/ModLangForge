import type { ModSummary } from '../lib/summary';
import { modUrl } from '../lib/config';
import { downloadsLabel, showStatusBadge } from '../lib/format';
import { t } from '../i18n/zh-TW';
import { BuiltinTag } from './BuiltinTag';
import { ModBanner } from './ModBanner';
import { ModIcon } from './ModIcon';
import { Icon } from './Icon';
import { StatusBadge } from './StatusBadge';

function progressText(mod: ModSummary): string {
  if (mod.status === 'builtin') return '';
  return mod.percent >= 100 ? t.common.complete : t.common.translatedPercent(Math.floor(mod.percent));
}

/** 首頁「熱門模組」的直式卡片：上方橫幅、圖示壓在橫幅邊緣，下方名稱、簡介與下載量 */
export function ModTile({ mod }: { readonly mod: ModSummary }) {
  return (
    <a href={modUrl(mod.modId)} className="card card-link flex h-full flex-col overflow-hidden p-0">
      <div className="h-28 shrink-0 overflow-hidden">
        <ModBanner src={mod.banner} name={mod.name} fallback="pattern" small />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 px-4 pb-4">
        <ModIcon src={mod.icon} name={mod.name} size={52} className="relative -mt-7 border-[3px] border-surface shadow-hair" />
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="min-w-0 truncate font-bold">{mod.name}</h3>
          {showStatusBadge(mod.status) && <StatusBadge status={mod.status} />}
        </div>
        <p className="line-clamp-2 text-[13px] text-muted">{mod.summary}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1 tabular-nums">{mod.downloads && <><Icon name="download" size={11} />{downloadsLabel(mod.downloads.count)}</>}</span>
          {mod.status === 'builtin' ? <BuiltinTag /> : <span className="inline-flex items-center gap-1">{mod.percent >= 100 && <Icon name="check" size={11} className="text-primary" />}{progressText(mod)}</span>}
        </div>
      </div>
    </a>
  );
}
