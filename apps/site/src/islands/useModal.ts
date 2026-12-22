import { useEffect, useRef } from 'react';

const FOCUSABLE = 'button, input, textarea, select, a[href], [tabindex]:not([tabindex="-1"])';

/** 鎖住背景捲動，回傳還原函式。html 有 overflow-x: clip，body 的 overflow 不會傳到視窗，所以鎖在 html 上 */
function lockScroll(): () => void {
  const root = document.documentElement;
  const previous = root.style.overflow;
  root.style.overflow = 'hidden';
  return () => {
    root.style.overflow = previous;
  };
}

function trapTab(e: KeyboardEvent, box: HTMLElement): void {
  const items = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.hasAttribute('disabled'));
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (!first || !last) return e.preventDefault();
  if (!box.contains(active)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && (active === first || active === box)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
}

/**
 * 開啟時把焦點移入對話框（優先 `[data-autofocus]`）、Escape 關閉、Tab 在框內循環、鎖住背景捲動，
 * 關閉後焦點還給開啟者。框內元素不可使用 autoFocus，否則會搶在記錄開啟者之前取得焦點。
 */
export function useModal(open: boolean, close: () => void) {
  const box = useRef<HTMLDivElement>(null);
  // close 每次 render 可能是新函式；用 ref 保存，避免 effect 重跑而讓焦點跳來跳去
  const latestClose = useRef(close);
  useEffect(() => {
    latestClose.current = close;
  });
  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement as HTMLElement | null;
    (box.current?.querySelector<HTMLElement>('[data-autofocus]') ?? box.current)?.focus();
    const unlock = lockScroll();
    const onKey = (e: KeyboardEvent) => {
      // 輸入法組字中的按鍵（例如用 Escape 取消選字）不處理
      if (e.isComposing) return;
      if (e.key === 'Escape') return latestClose.current();
      if (e.key === 'Tab' && box.current) trapTab(e, box.current);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      unlock();
      opener?.focus();
    };
  }, [open]);
  return box;
}
