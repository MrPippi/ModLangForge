import type { ModSummary } from '../lib/summary';
import { modUrl } from '../lib/config';
import { downloadsLabel, LOADER_LABELS, showStatusBadge } from '../lib/format';
import { versionRange } from '../islands/pickVersion';
import { t } from '../i18n/zh-TW';
import { BuiltinTag } from './BuiltinTag';
import { Icon } from './Icon';
import { ModIcon } from './ModIcon';
import { ProgressRing } from './ProgressRing';
import { StatusBadge } from './StatusBadge';

/** 模組目錄的模組卡片：左圖示、中間名稱與簡介與小標籤、右側進度環；版本只顯示範圍 */
export function ModCard({ mod }: { readonly mod: ModSummary }) {
  return (
    <a href={modUrl(mod.modId)} className="card card-link flex h-full items-start gap-3.5">
      <ModIcon src={mod.icon} name={mod.name} size={52} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="min-w-0 truncate font-semibold">{mod.name}</h3>
          {showStatusBadge(mod.status) && <StatusBadge status={mod.status} />}
        </div>
        {mod.nameZh && <p className="-mt-1 truncate text-[13px] text-muted">{mod.nameZh}</p>}
        <p className="line-clamp-2 text-sm text-muted">{mod.summary}</p>
        <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
          {mod.downloads !== null && (
            <span className="chip">
              <Icon name="download" size={11} />{downloadsLabel(mod.downloads.count)} <span>{t.common.platformNames[mod.downloads.platform]}</span>
            </span>
          )}
          <span className="chip">Minecraft {versionRange(mod.mcVersions)}</span>
          <span className="chip">{mod.loaders.map((l) => LOADER_LABELS[l]).join(' / ')}</span>
          {mod.status !== 'builtin' && mod.builtinPercent !== null && <span className="chip">{t.builtin.partial(mod.builtinPercent)}</span>}
          {mod.hasGuide && <span className="chip">{t.common.hasGuide}</span>}
        </div>
      </div>
      {mod.status === 'builtin' ? (
        <BuiltinTag />
      ) : (
        <ProgressRing translated={mod.translated} total={mod.total} percent={mod.percent} />
      )}
    </a>
  );
}
