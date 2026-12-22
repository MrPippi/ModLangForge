import type { ReactNode } from 'react';
import { useModal } from '../../islands/useModal';

interface ModalProps {
  readonly title: string;
  /** Escape 時呼叫 */
  readonly onClose: () => void;
  readonly children: ReactNode;
  readonly wide?: boolean;
}

export function Modal({ title, onClose, children, wide = false }: ModalProps) {
  const box = useModal(true, onClose);
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]">
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl bg-surface shadow-raise outline-none ${wide ? 'max-w-2xl' : 'max-w-md'}`}
      >
        <h2 className="border-b border-line px-5 py-4 text-[22px] font-bold">{title}</h2>
        <div className="overflow-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}
