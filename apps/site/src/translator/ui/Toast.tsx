import { useEffect } from 'react';
import { Icon } from '../../components/Icon';
import { type Toast as ToastData, useToasts } from '../store/toastStore';

const AUTO_DISMISS_MS = 6000;

function ToastItem({ toast }: { readonly toast: ToastData }) {
  const dismiss = useToasts((s) => s.dismiss);

  // 錯誤訊息要留到使用者看完自己關閉
  useEffect(() => {
    if (toast.kind === 'error') return undefined;
    const timer = setTimeout(() => dismiss(toast.id), AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [toast.id, toast.kind, dismiss]);

  const color = toast.kind === 'error' ? 'bg-danger text-on-danger' : 'bg-fg text-bg';
  return (
    <div className={`${color} pointer-events-auto flex items-center gap-3 rounded-xl py-1 pr-1 pl-4 text-sm shadow-raise`}>
      <span className="flex-1">{toast.message}</span>
      <button type="button" aria-label="關閉" className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg hover:bg-black/15" onClick={() => dismiss(toast.id)}>
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}

export function ToastContainer() {
  const toasts = useToasts((s) => s.toasts);
  const list = (kind: ToastData['kind']) => toasts.filter((x) => x.kind === kind).map((x) => <ToastItem key={x.id} toast={x} />);
  // 兩個 live region 一直存在，訊息加入時螢幕報讀器才會讀出
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 left-4 z-50 flex flex-col gap-2 sm:left-auto sm:w-80">
      <div role="alert" aria-atomic="false" className="flex flex-col gap-2">{list('error')}</div>
      <div role="status" aria-atomic="false" className="flex flex-col gap-2">{list('info')}</div>
    </div>
  );
}
