import { t } from '../i18n/zh-TW';
import { modpackUrl } from '../lib/config';
import { LOADER_LABELS } from '../lib/format';
import { modpackDisplayName, type ModpackSummary, type QuestSummary } from '../lib/modpackSummary';
import { packHue } from './packHue';
import { StatusBadge } from './StatusBadge';

function questLine(quests: QuestSummary): string {
  return quests.status === 'supported' ? t.modpacks.quests(quests.percent) : t.modpacks.questsUnsupported;
}

function includedPercent(pack: ModpackSummary): number {
  return pack.totalMods > 0 ? Math.min(100, (pack.includedMods / pack.totalMods) * 100) : 0;
}

/** 整合包目錄的一張橫向卡片：左側色塊橫幅，右側名稱、版本、收錄進度與整合包文字狀態 */
export function ModpackCard({ pack }: { readonly pack: ModpackSummary }) {
  const hue = packHue(pack.id);
  const banner = { backgroundImage: `linear-gradient(135deg, hsl(${hue} 45% 52%), hsl(${(hue + 30) % 360} 40% 28%))` };
  return (
    <article className="card card-link relative grid overflow-hidden p-0 md:grid-cols-[240px_minmax(0,1fr)]">
      <div className="min-h-[96px] md:min-h-[140px]" style={banner} aria-hidden="true" />
      <div className="grid min-w-0 content-start gap-2.5 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[19px] font-bold">
            <a className="after:absolute after:inset-0 after:content-[''] hover:underline" href={modpackUrl(pack.id)}>{modpackDisplayName(pack)}</a>
          </h2>
          <span className="chip">Minecraft {pack.mcVersion}</span>
          <span className="chip">{LOADER_LABELS[pack.loader]}</span>
          <StatusBadge status={pack.status} />
        </div>
        <p className="text-sm text-muted">{pack.summary}</p>
        <div className="grid gap-1.5">
          <p className="text-sm font-bold tabular-nums">{t.modpacks.includedMods(pack.includedMods, pack.totalMods)}</p>
          <div className="h-2 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
            <div className="h-full rounded-full bg-primary" style={{ width: `${includedPercent(pack)}%` }} />
          </div>
        </div>
        {pack.kubejs
          ? <p className="text-sm text-muted">{t.modpacks.kubejs(pack.kubejs.percent)}</p>
          : !pack.ftbquests && <p className="text-sm text-muted">{t.modpacks.noKubejs}</p>}
        {pack.ftbquests && <p className="text-sm text-muted">{questLine(pack.ftbquests)}</p>}
      </div>
    </article>
  );
}
