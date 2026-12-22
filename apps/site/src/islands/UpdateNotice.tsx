import { Icon } from '../components/Icon';
import { t } from '../i18n/zh-TW';
import { type RevisionsLoader, usePackUpdates } from './packUpdates';

/** 首頁：下載過的資源包有新翻譯時顯示；沒有下載過任何資源包時不發出請求 */
export default function UpdateNotice({ load }: { readonly load?: RevisionsLoader }) {
  const updates = usePackUpdates(load);
  if (updates.length === 0) return null;
  return (
    <p className="mt-6 flex flex-wrap items-center gap-x-3 rounded-xl bg-info-soft px-4 py-1.5 text-sm text-fg">
      <Icon name="download" size={14} className="text-info" />
      {t.updates.notice(updates.length)}
      <a className="link inline-flex min-h-11 items-center gap-1" href="/pack/">{t.updates.noticeLink}<Icon name="arrowRight" size={12} /></a>
    </p>
  );
}
