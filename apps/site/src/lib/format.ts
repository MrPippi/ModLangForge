import type { CatalogMod, SourceVersion } from '@mlf/core/catalog';
import { versionRange } from '../islands/pickVersion';
import { SITE_SHORT_NAME } from './config';
import type { SummaryStatus } from './summary';

export const STATUS_LABELS: Readonly<Record<SummaryStatus, string>> = {
  machine: '機器翻譯・待校對',
  partial: '部分校對',
  reviewed: '已校對',
  builtin: '內建繁中',
};

export const LOADER_LABELS: Readonly<Record<CatalogMod['loaders'][number], string>> = {
  forge: 'Forge',
  neoforge: 'NeoForge',
  fabric: 'Fabric',
  quilt: 'Quilt',
};

/** 載入器名稱以「 / 」連接，例如「NeoForge / Fabric」 */
export function formatLoaders(loaders: readonly CatalogMod['loaders'][number][]): string {
  return loaders.map((l) => LOADER_LABELS[l]).join(' / ');
}

export function formatSourceVersion(v: Pick<SourceVersion, 'modVersion' | 'mcVersion' | 'loader'>): string {
  return [v.mcVersion, LOADER_LABELS[v.loader], v.modVersion].filter((part) => part !== undefined).join(' · ');
}

export function displayName(meta: { readonly name: string; readonly nameZh?: string | null }): string {
  return meta.nameZh ? `${meta.name}（${meta.nameZh}）` : meta.name;
}

export function modPageTitle(meta: Pick<CatalogMod, 'name' | 'nameZh'>): string {
  return `${displayName(meta)} 繁體中文翻譯下載 | ${SITE_SHORT_NAME}`;
}

export function builtinPageTitle(meta: Pick<CatalogMod, 'name' | 'nameZh'>): string {
  return `${displayName(meta)} 已內建繁體中文 | ${SITE_SHORT_NAME}`;
}

/** 搜尋結果大約只顯示這麼長的摘要 */
const DESCRIPTION_MAX = 160;

function clampDescription(text: string): string {
  const chars = [...text];
  return chars.length <= DESCRIPTION_MAX ? text : `${chars.slice(0, DESCRIPTION_MAX - 1).join('')}…`;
}

export function modPageDescription(meta: Pick<CatalogMod, 'name' | 'nameZh' | 'summary' | 'mcVersions'>, percent: number): string {
  return clampDescription(`${displayName(meta)} 繁體中文語言包，完成度 ${percent}%，支援 Minecraft ${versionRange(meta.mcVersions)}。${meta.summary}`);
}

export function builtinPageDescription(meta: Pick<CatalogMod, 'name' | 'nameZh' | 'summary' | 'mcVersions'>): string {
  return clampDescription(`${displayName(meta)} 本身已內建完整繁體中文，支援 Minecraft ${versionRange(meta.mcVersions)}。${meta.summary}`);
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${y} 年 ${Number(m)} 月 ${Number(d)} 日` : iso;
}

export function formatPercent(percent: number): string {
  return `${Math.max(0, Math.min(100, Math.round(percent)))}%`;
}

const WAN = 10_000;
const YI = 100_000_000;

/** < 1 萬完整數字；< 1 億「N 萬」；≥ 1 億「X.Y 億」 */
export function formatDownloads(n: number): string {
  if (n < WAN) return n.toLocaleString('en-US');
  if (n < YI) return `${Math.floor(n / WAN).toLocaleString('en-US')} 萬`;
  const yi = Math.floor((n / YI) * 10) / 10;
  return `${yi.toLocaleString('en-US', { maximumFractionDigits: 1 })} 億`;
}

/** 「9,840 萬次」「9,999 次」：萬／億後不加空白 */
export function downloadsValue(n: number): string {
  const text = formatDownloads(n);
  const joiner = text.endsWith('萬') || text.endsWith('億') ? '' : ' ';
  return `${text}${joiner}次`;
}

export function downloadsLabel(n: number): string {
  return `${downloadsValue(n)}下載`;
}

/** 小標籤（載入器、Minecraft 版本等）的共用 class */
export const CHIP_CLASS = 'chip';

/** Minecraft 顏色與樣式代碼（§a、§l、§r…）；網頁上看不出效果，只會變成亂碼 */
const COLOR_CODE = /§[0-9a-fk-orx]/gi;

/** 譯文預覽顯示用：拿掉顏色代碼，只留下玩家在遊戲中會看到的文字 */
export function stripColorCodes(text: string): string {
  return text.replace(COLOR_CODE, '');
}

/** 機器翻譯是大多數模組的預設狀態、內建繁中另有標籤，列表上只標出有人校對過的模組 */
export function showStatusBadge(status: SummaryStatus): boolean {
  return status === 'partial' || status === 'reviewed';
}
