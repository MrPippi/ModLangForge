import { useCallback, useEffect, useState } from 'react';
import type { FetchLike } from '../islands/api';
import { DATA_TIMEOUT_MS } from '../lib/config';

const INDEX_URL = '/api/v1/index.json';

export interface ModEntry {
  readonly modId: string;
  readonly name: string;
  readonly icon: string | null;
}

let cache: Promise<readonly ModEntry[]> | null = null;

/** 測試用：清掉快取 */
export function clearModNames(): void {
  cache = null;
}

function toEntry(m: unknown): ModEntry[] {
  if (typeof m !== 'object' || m === null) return [];
  const { modId, name, icon } = m as { modId?: unknown; name?: unknown; icon?: unknown };
  if (typeof modId !== 'string' || typeof name !== 'string') return [];
  return [{ modId, name, icon: typeof icon === 'string' ? icon : null }];
}

async function loadMods(fetchImpl: FetchLike): Promise<readonly ModEntry[]> {
  const res = await fetchImpl(INDEX_URL, { signal: AbortSignal.timeout(DATA_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = (await res.json()) as { mods?: unknown };
  if (!Array.isArray(body.mods)) throw new Error('invalid mod index');
  return body.mods.flatMap(toEntry).sort((a, b) => a.name.localeCompare(b.name));
}

/** 模組 ID 或名稱包含關鍵字（不分大小寫）；空白關鍵字全部符合 */
export function matchesMod(mod: ModEntry, query: string): boolean {
  const q = query.trim().toLowerCase();
  return q === '' || mod.modId.toLowerCase().includes(q) || mod.name.toLowerCase().includes(q);
}

export interface ModList {
  readonly mods: readonly ModEntry[];
  readonly status: 'loading' | 'ready' | 'error';
  readonly retry: () => void;
}

/** 站上所有模組（依英文名稱排序）；讀取失敗不快取，可用 retry 重讀 */
export function useModList(fetchImpl: FetchLike): ModList {
  const [state, setState] = useState<Pick<ModList, 'mods' | 'status'>>({ mods: [], status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    const pending = cache ?? loadMods(fetchImpl);
    cache = pending;
    pending.then(
      (mods) => { if (alive) setState({ mods, status: 'ready' }); },
      () => {
        if (cache === pending) cache = null;
        if (alive) setState({ mods: [], status: 'error' });
      },
    );
    return () => { alive = false; };
  }, [fetchImpl, attempt]);
  const retry = useCallback(() => {
    setState({ mods: [], status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);
  return { ...state, retry };
}
