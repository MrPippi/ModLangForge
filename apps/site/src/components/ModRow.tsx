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

/** 模組目錄條列模式的一列：緊湊單行，窄螢幕時中繼資訊自動換行 */
export function ModRow({ mod }: { readonly mod: ModSummary }) {
  return (
    <a href={modUrl(mod.modId)} className="card card-link flex items-center gap-3 px-3.5 py-3">
      <ModIcon src={mod.icon} name={mod.name} size={40} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h3 className="min-w-0 truncate font-semibold">{mod.name}</h3>
          {mod.nameZh && <span className="truncate text-sm text-muted">{mod.nameZh}</span>}
          {showStatusBadge(mod.status) && <StatusBadge status={mod.status} />}
        </div>
        <p className="truncate text-sm text-muted">{mod.summary}</p>
        <p className="mt-0.5 flex flex-wrap gap-x-2 text-[13px] text-subtle">
          <span>Minecraft {versionRange(mod.mcVersions)}</span>
          <span aria-hidden="true">·</span>
          <span>{mod.loaders.map((l) => LOADER_LABELS[l]).join(' / ')}</span>
          {mod.downloads !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                <Icon name="download" size={11} />{downloadsLabel(mod.downloads.count)} <span>{t.common.platformNames[mod.downloads.platform]}</span>
              </span>
            </>
          )}
          {mod.status !== 'builtin' && mod.builtinPercent !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span>{t.builtin.partial(mod.builtinPercent)}</span>
            </>
          )}
          {mod.hasGuide && (
            <>
              <span aria-hidden="true">·</span>
              <span>{t.common.hasGuide}</span>
            </>
          )}
        </p>
      </div>
      {mod.status === 'builtin' ? (
        <BuiltinTag />
      ) : (
        <ProgressRing translated={mod.translated} total={mod.total} percent={mod.percent} />
      )}
    </a>
  );
}
