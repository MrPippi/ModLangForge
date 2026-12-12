import { useId } from 'react';
import { platformModUrl, type ModpackMod } from '@mlf/core/modpack';
import { t } from '../i18n/zh-TW';
import { modUrl } from '../lib/config';
import { type IncludedMod, modpackDisplayName } from '../lib/modpackSummary';
import { BuiltinTag } from './BuiltinTag';
import { Icon } from './Icon';

interface ModpackModListProps {
  readonly included: readonly IncludedMod[];
  readonly missing: readonly ModpackMod[];
}

const ROW = 'flex flex-wrap items-center gap-3 px-4 py-2.5';

function hueOf(text: string): number {
  return [...text].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 360, 11);
}

/** 沒有圖示時的字母方塊（只用名稱首字，不代表任何譯名） */
function LetterTile({ name, muted }: { readonly name: string; readonly muted: boolean }) {
  const letter = name.replace(/^\W+/, '').charAt(0).toUpperCase() || '?';
  const style = { backgroundColor: `hsl(${hueOf(name)} 35% ${muted ? 60 : 45}%)` };
  return (
    <span aria-hidden="true" className="inline-grid size-9 shrink-0 place-items-center rounded-lg text-[15px] font-bold text-white" style={style}>
      {letter}
    </span>
  );
}

function IncludedRow({ mod }: { readonly mod: IncludedMod }) {
  return (
    <li className={ROW}>
      <LetterTile name={mod.name} muted={false} />
      <a className="min-w-0 flex-1 font-semibold text-fg hover:text-link hover:underline" href={modUrl(mod.modId)}>{modpackDisplayName(mod)}</a>
      {mod.builtin ? (
        <BuiltinTag />
      ) : (
        <span className="badge badge-ok tabular-nums">{t.modpackPage.modPercent(mod.percent)}</span>
      )}
    </li>
  );
}

function MissingRow({ mod }: { readonly mod: ModpackMod }) {
  return (
    <li className={ROW}>
      <LetterTile name={mod.slug} muted />
      <span className="min-w-0 flex-1 font-mono text-sm break-all">{mod.slug}</span>
      <a className="link inline-flex min-h-11 items-center gap-1 text-sm" href={platformModUrl(mod)} rel="noopener noreferrer" target="_blank">
        {t.modpackPage.platforms[mod.platform]}
        <Icon name="external" size={10} />
        <span className="sr-only">{t.common.newWindow}</span>
      </a>
    </li>
  );
}

/** 整合包頁的模組清單：已收錄者連到模組頁並顯示完成度，未收錄者顯示 slug 與平台連結 */
export function ModpackModList({ included, missing }: ModpackModListProps) {
  const id = useId();
  return (
    <div className="grid gap-6">
      <section aria-labelledby={`${id}-included`}>
        <h3 id={`${id}-included`} className="mb-2 text-base font-bold">{t.modpackPage.includedTitle(included.length)}</h3>
        {included.length > 0 ? (
          <ul className="card divide-y divide-line p-0">
            {included.map((m) => <IncludedRow key={m.modId} mod={m} />)}
          </ul>
        ) : (
          <p className="text-sm text-muted">{t.modpackPage.noneIncluded}</p>
        )}
      </section>
      {missing.length > 0 && (
        <section aria-labelledby={`${id}-missing`}>
          <h3 id={`${id}-missing`} className="mb-1 text-base font-bold">{t.modpackPage.missingTitle(missing.length)}</h3>
          <p className="mb-2 text-sm text-muted">{t.modpackPage.missingNote}</p>
          <ul className="card divide-y divide-line p-0">
            {missing.map((m) => <MissingRow key={`${m.platform}:${m.projectId}`} mod={m} />)}
          </ul>
        </section>
      )}
    </div>
  );
}
