import { useSyncExternalStore } from 'react';
import { MOD_ID_PATTERN } from '@mlf/core/modId';
import type { Revision } from '../lib/revision';
import { isGameVersion } from './gameVersion';

export const DOWNLOAD_LOG_KEY = 'mlf.downloads.v1';
const MAX_RECORDS = 30;

export interface LoggedMod {
  readonly id: string;
  readonly name: string;
  /** 下載當時的譯文指紋 */
  readonly revision: Revision;
}

interface RecordBase {
  readonly mcVersion: string;
  /** 下載日期，YYYY-MM-DD */
  readonly date: string;
  readonly mods: readonly LoggedMod[];
}

export type DownloadRecord =
  | (RecordBase & { readonly kind: 'mods' })
  | (RecordBase & { readonly kind: 'modpack'; readonly id: string; readonly name: string; /** 整合包自己的文字的指紋 */ readonly own: string });

const EMPTY: readonly DownloadRecord[] = [];
const listeners = new Set<() => void>();

/** 重新下載時會取代的是同一筆：單一模組看模組與版本，合併資源包看版本，整合包看整合包 */
export function recordKey(r: DownloadRecord): string {
  if (r.kind === 'modpack') return `modpack:${r.id}`;
  return r.mods.length === 1 ? `mod:${r.mods[0]!.id}@${r.mcVersion}` : `merged@${r.mcVersion}`;
}

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object';
const isText = (v: unknown): v is string => typeof v === 'string' && v !== '';
const isId = (v: unknown): v is string => typeof v === 'string' && MOD_ID_PATTERN.test(v);
const isRevision = (v: unknown): v is Revision => isObject(v) && isText(v.all) && isText(v.used);
const isLoggedMod = (v: unknown): v is LoggedMod => isObject(v) && isId(v.id) && isText(v.name) && isRevision(v.revision);

function isRecord(v: unknown): v is DownloadRecord {
  if (!isObject(v) || !isText(v.mcVersion) || !isGameVersion(v.mcVersion) || !isText(v.date)) return false;
  if (!Array.isArray(v.mods) || !v.mods.every(isLoggedMod)) return false;
  // 整合包可以只有自己的文字，沒有收錄模組
  return v.kind === 'modpack' ? isText(v.id) && isText(v.name) && isText(v.own) : v.kind === 'mods' && v.mods.length > 0;
}

function parse(raw: string | null): readonly DownloadRecord[] {
  if (raw === null) return EMPTY;
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter(isRecord) : EMPTY;
  } catch {
    return EMPTY;
  }
}

/** useSyncExternalStore 需要內容不變時回傳同一個參考 */
let cached: { readonly raw: string | null; readonly records: readonly DownloadRecord[] } = { raw: null, records: EMPTY };

export function readDownloads(): readonly DownloadRecord[] {
  try {
    const raw = localStorage.getItem(DOWNLOAD_LOG_KEY);
    if (raw !== cached.raw) cached = { raw, records: parse(raw) };
    return cached.records;
  } catch {
    return EMPTY;
  }
}

function write(records: readonly DownloadRecord[]): void {
  try {
    localStorage.setItem(DOWNLOAD_LOG_KEY, JSON.stringify(records));
  } catch {
    // 儲存被停用或已滿時只是沒有更新提醒，不影響下載
  }
  listeners.forEach((notify) => notify());
}

/** 新的紀錄放最前面，取代同一個資源包的舊紀錄 */
export function logDownload(record: DownloadRecord): void {
  const key = recordKey(record);
  write([record, ...readDownloads().filter((r) => recordKey(r) !== key)].slice(0, MAX_RECORDS));
}

export function forgetDownload(key: string): void {
  write(readDownloads().filter((r) => recordKey(r) !== key));
}

function subscribe(notify: () => void): () => void {
  listeners.add(notify);
  window.addEventListener('storage', notify);
  return () => {
    listeners.delete(notify);
    window.removeEventListener('storage', notify);
  };
}

/** 伺服器與 hydration 首次渲染一律為空 */
export function useDownloads(): readonly DownloadRecord[] {
  return useSyncExternalStore(subscribe, readDownloads, () => EMPTY);
}

/** 使用者當地的今天，YYYY-MM-DD */
export function localDate(now = new Date()): string {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}
