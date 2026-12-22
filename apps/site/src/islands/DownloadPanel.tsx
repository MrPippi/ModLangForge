import { useState } from 'react';
import { Icon } from '../components/Icon';
import { InstallGuide } from '../components/InstallGuide';
import { t } from '../i18n/zh-TW';
import { formatDate } from '../lib/format';
import { hasNewTexts, type ModRevisions, revisionFor } from '../lib/revision';
import { useHydratedCart } from './cartStore';
import { rememberGameVersion, useGameVersion } from './gameVersion';
import { useDownloads } from './downloadLog';
import { logModsDownload } from './redownload';
import { pickDefaultVersion, sortVersions } from './pickVersion';
import { VersionDownload } from './VersionDownload';

interface DownloadPanelProps {
  readonly modId: string;
  readonly mcVersions: readonly string[];
  /** 目前的譯文指紋，用來提醒下載過的玩家有新翻譯 */
  readonly revisions?: ModRevisions;
}

type Phase = 'idle' | 'working' | 'error';

/** 單獨下載過這個模組、之後有新翻譯的紀錄；併在合併資源包裡的在合併資源包頁提醒 */
function useOutdatedDownload(modId: string, revisions: ModRevisions | undefined) {
  return useDownloads().find((r) => r.kind === 'mods' && r.mods.length === 1 && r.mods[0]!.id === modId && hasNewTexts(r.mods[0]!.revision, revisionFor(revisions, r.mcVersion)));
}

export default function DownloadPanel({ modId, mcVersions, revisions }: DownloadPanelProps) {
  const versions = sortVersions(mcVersions);
  const remembered = useGameVersion();
  const [chosen, setChosen] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState<string | null>(null);
  const missing = remembered !== null && !versions.includes(remembered);
  const version = chosen ?? (remembered === null || missing ? pickDefaultVersion(versions) : remembered);
  const [phase, setPhase] = useState<Phase>('idle');
  const cart = useHydratedCart();
  const outdated = useOutdatedDownload(modId, revisions);
  const inCart = cart.items.includes(modId);

  const changeVersion = (next: string) => {
    setChosen(next);
    // 這個模組沒有玩家平常的版本時，改選只算這一次，不蓋掉記住的版本
    if (!missing) rememberGameVersion(next);
  };

  const download = async () => {
    setPhase('working');
    setDownloaded(null);
    try {
      // 打包程式較大，按下載時才載入
      const { buildPack, fetchModData, saveBlob } = await import('./downloadPack');
      const payload = await fetchModData(modId);
      if (!payload) throw new Error(`${modId} not found`);
      saveBlob(await buildPack([payload], version));
      setDownloaded(version);
      logModsDownload([payload], version);
      setPhase('idle');
    } catch (err) {
      if (import.meta.env.DEV) console.error('download failed', err);
      setPhase('error');
    }
  };

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <VersionDownload versions={versions} version={version} disabled={phase === 'working'} onVersionChange={changeVersion} onDownload={() => void download()}>
          {phase === 'working' ? t.download.working : <><Icon name="download" />{t.download.button}</>}
        </VersionDownload>
        <button
          type="button"
          className="btn btn-secondary"
          aria-pressed={inCart}
          onClick={() => (inCart ? cart.remove(modId) : cart.add(modId))}
        >
          {inCart ? <><Icon name="check" />{t.download.inPack}</> : <><Icon name="plus" />{t.download.addToPack}</>}
        </button>
      </div>
      {missing && chosen === null && <p className="w-0 min-w-full text-sm text-muted">{t.download.versionMissing(remembered, version)}</p>}
      {outdated && downloaded === null && (
        <p className="w-0 min-w-full rounded-lg bg-info-soft px-3 py-2 text-sm text-fg">
          {t.updates.modOutdated(formatDate(outdated.date), outdated.mcVersion)}
        </p>
      )}
      <InstallGuide version={downloaded} />
      {phase === 'error' && (
        <p role="alert" className="flex w-full flex-wrap items-center gap-x-2 text-sm text-danger">
          {t.download.failed}
          <button type="button" className="link inline-flex min-h-11 items-center" onClick={() => void download()}>{t.download.retry}</button>
        </p>
      )}
    </div>
  );
}
