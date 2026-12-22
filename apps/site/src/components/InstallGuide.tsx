import { t } from '../i18n/zh-TW';
import { Icon } from './Icon';

/** 下載完成後的安裝步驟；version 為剛下載的資源包版本，還沒下載時為 null */
export function InstallGuide({ version }: { readonly version: string | null }) {
  return (
    <>
      <span role="status" className="sr-only">{version === null ? '' : t.install.announced}</span>
      {version !== null && (
        // w-0 min-w-full：填滿所在欄位，但不把欄位撐寬
        <div className="w-0 min-w-full">
          <div className="rounded-xl bg-primary-soft p-4 text-sm text-fg">
            <p className="flex items-center gap-2 font-bold"><Icon name="checkCircle" size={16} className="shrink-0 text-link" />{t.install.title}</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              {t.install.steps.map((step) => <li key={step}>{step}</li>)}
            </ol>
            <details className="group mt-1">
              <summary className="link inline-flex min-h-11 list-none items-center gap-1.5 [&::-webkit-details-marker]:hidden">
                {t.install.stillEnglish}
                <Icon name="plus" size={12} className="transition-transform group-open:rotate-45" />
              </summary>
              <ul className="list-disc space-y-1 pl-5">
                {t.install.checks(version).map((check) => <li key={check}>{check}</li>)}
              </ul>
            </details>
          </div>
        </div>
      )}
    </>
  );
}
