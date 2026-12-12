import type { ReactNode } from 'react';
import { LOADERS } from '@mlf/core/catalog';
import { t } from '../i18n/zh-TW';
import { LOADER_LABELS } from '../lib/format';
import { SUMMARY_STATUSES, type ModSummary } from '../lib/summary';
import { ALL, toggleValue, type ModFilter } from './filterMods';

interface Props {
  readonly id: string;
  readonly open: boolean;
  readonly mods: readonly ModSummary[];
  readonly versions: readonly string[];
  readonly filter: ModFilter;
  readonly disabled: boolean;
  readonly onChange: (next: ModFilter) => void;
}

function CheckRow(props: {
  readonly label: string;
  readonly count: number | null;
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-2 text-sm transition-colors hover:bg-surface-2 has-disabled:cursor-default has-disabled:opacity-60 lg:min-h-9">
      <input type="checkbox" className="size-4.5 accent-primary" checked={props.checked} disabled={props.disabled} onChange={props.onToggle} />
      <span>{props.label}</span>{' '}
      {props.count !== null && <span className="ml-auto text-xs text-subtle tabular-nums">{props.count}</span>}
    </label>
  );
}

function Group({ legend, children }: { readonly legend: string; readonly children: ReactNode }) {
  return (
    <fieldset className="grid gap-0.5">
      <legend className="mb-1.5 text-xs font-bold text-subtle">{legend}</legend>
      {children}
    </fieldset>
  );
}

/** 模組目錄的篩選側欄：載入器與翻譯狀態可多選並顯示各自的模組數，版本單選；有附手冊翻譯的模組時可只看這些 */
export function CatalogFilters({ id, open, mods, versions, filter, disabled, onChange }: Props) {
  const count = (pred: (m: ModSummary) => boolean): number | null => (disabled ? null : mods.filter(pred).length);
  // 目前沒有任何模組附手冊翻譯時不顯示，免得選了只會得到空清單
  const showGuide = filter.guideOnly || mods.some((m) => m.hasGuide);
  return (
    <aside
      id={id}
      aria-label={t.mods.filtersLabel}
      className={`${open ? 'card grid' : 'hidden'} gap-5 lg:sticky lg:top-32 lg:grid lg:p-0 lg:shadow-none lg:[background:transparent]`}
    >
      <Group legend={t.mods.filterLoader}>
        {LOADERS.map((l) => (
          <CheckRow
            key={l}
            label={LOADER_LABELS[l]}
            count={count((m) => m.loaders.some((x) => x === l))}
            checked={filter.loaders.includes(l)}
            disabled={disabled}
            onToggle={() => onChange({ ...filter, loaders: toggleValue(filter.loaders, l) })}
          />
        ))}
      </Group>
      <Group legend={t.mods.filterStatus}>
        {SUMMARY_STATUSES.map((s) => (
          <CheckRow
            key={s}
            label={t.mods.statusOptions[s]}
            count={count((m) => m.status === s)}
            checked={filter.statuses.includes(s)}
            disabled={disabled}
            onToggle={() => onChange({ ...filter, statuses: toggleValue(filter.statuses, s) })}
          />
        ))}
      </Group>
      <label className="grid gap-1.5">
        <span className="text-xs font-bold text-subtle">{t.mods.filterVersion}</span>
        <select className="input" value={filter.version} disabled={disabled} onChange={(e) => onChange({ ...filter, version: e.target.value })}>
          <option value={ALL}>{t.mods.allVersions}</option>
          {versions.map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
      </label>
      {showGuide && (
        <Group legend={t.mods.filterOther}>
          <CheckRow
            label={t.mods.guideOnly}
            count={count((m) => m.hasGuide)}
            checked={filter.guideOnly}
            disabled={disabled}
            onToggle={() => onChange({ ...filter, guideOnly: !filter.guideOnly })}
          />
        </Group>
      )}
    </aside>
  );
}
