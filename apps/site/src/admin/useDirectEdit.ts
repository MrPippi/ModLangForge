import { useMemo, useRef, useState } from 'react';
import type { FetchLike } from '../islands/api';
import type { AdminApi } from './adminApi';
import { buildHits, latestApproved } from './editorHits';
import { fetchModStrings, type ModStrings } from './modStrings';
import { s } from './strings';

export type Message = { readonly kind: 'ok' | 'error'; readonly text: string };
type Loaded = { readonly modId: string; readonly strings: ModStrings; readonly draftsFailed: boolean };
type Overrides = Readonly<Record<string, string>>;

export function useDirectEdit(api: AdminApi, fetchImpl: FetchLike) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [overrides, setOverrides] = useState<Overrides>({});
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  const [loading, setLoading] = useState(false);
  const inFlight = useRef(new Set<string>());
  /** 只採用最後一次開啟的回應，較慢的舊回應不能蓋掉較新的模組 */
  const latestOpen = useRef(0);
  const shownMod = useRef<string | null>(null);

  const open = async (rawId: string) => {
    const modId = rawId.trim();
    const request = ++latestOpen.current;
    setMessage(null);
    setLoading(true);
    const [strings, approved] = await Promise.all([fetchModStrings(modId, fetchImpl), api.listSuggestions('approved', modId)]);
    if (request !== latestOpen.current) return;
    setLoading(false);
    if (!strings) {
      shownMod.current = null;
      setLoaded(null);
      setMessage({ kind: 'error', text: s.modNotFound });
      return;
    }
    setOverrides(approved.ok ? latestApproved(approved.data.suggestions) : {});
    shownMod.current = modId;
    setLoaded({ modId, strings, draftsFailed: !approved.ok });
  };

  const commit = async (modId: string, key: string, target: string) => {
    const slot = `${modId}\n${key}`;
    if (inFlight.current.has(slot)) {
      setMessage({ kind: 'error', text: s.stillSaving(key) });
      return;
    }
    inFlight.current.add(slot);
    const result = await api.directEdit(modId, key, target);
    inFlight.current.delete(slot);
    // 儲存期間若已換到別的模組，不把同名條目套到新模組上
    if (result.ok && shownMod.current === modId) setOverrides((prev) => ({ ...prev, [key]: target }));
    setMessage(result.ok ? { kind: 'ok', text: s.saved(key) } : { kind: 'error', text: result.message });
  };

  const hits = useMemo(() => (loaded ? buildHits(loaded.modId, loaded.strings, overrides, query) : []), [loaded, overrides, query]);
  return { loaded, loading, hits, query, setQuery, message, open, commit };
}
