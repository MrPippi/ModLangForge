import { useSyncExternalStore } from 'react';
import { PACK_FORMATS } from '@mlf/core/packFormats';

export const GAME_VERSION_KEY = 'mlf.mcVersion.v1';

const listeners = new Set<() => void>();

export function isGameVersion(value: string): boolean {
  return PACK_FORMATS.some((f) => f.mcVersion === value);
}

/** 玩家上次選的 Minecraft 版本；沒選過、值不合法或儲存被停用時為 null */
export function readGameVersion(): string | null {
  try {
    const value = localStorage.getItem(GAME_VERSION_KEY);
    return value !== null && isGameVersion(value) ? value : null;
  } catch {
    return null;
  }
}

export function rememberGameVersion(version: string): void {
  if (!isGameVersion(version)) return;
  try {
    localStorage.setItem(GAME_VERSION_KEY, version);
  } catch {
    // 儲存被停用時只是不記住，不影響下載
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void): () => void {
  listeners.add(notify);
  window.addEventListener('storage', notify);
  return () => {
    listeners.delete(notify);
    window.removeEventListener('storage', notify);
  };
}

/** 記住的版本；伺服器與 hydration 首次渲染一律為 null */
export function useGameVersion(): string | null {
  return useSyncExternalStore(subscribe, readGameVersion, () => null);
}
