/** `<details>` 選單：點外面、焦點移出或按 Escape 時收起。回傳解除監聽的函式 */
export function bindMenuDismiss(details: HTMLDetailsElement): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  const setClosed = () => {
    details.open = false;
  };
  document.addEventListener('pointerdown', (e) => {
    if (details.open && !details.contains(e.target as Node)) setClosed();
  }, { signal });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !details.open) return;
    setClosed();
    details.querySelector('summary')?.focus();
  }, { signal });
  details.addEventListener('focusout', (e) => {
    const next = e.relatedTarget as Node | null;
    if (next && !details.contains(next)) setClosed();
  }, { signal });
  return () => controller.abort();
}
