import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useBackHandler } from '../lib/native';

/** Bottom sheet on phones, centred dialog on wider screens. Closes with back, the scrim or the button. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useBackHandler(true, onClose);
  return createPortal(
    <div
      dir="rtl"
      onClick={onClose}
      className="sheet-backdrop-open fixed inset-0 z-[10001] flex items-end justify-center bg-black/55 sm:items-center sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="sheet-card-open flex max-h-[86dvh] w-full max-w-lg flex-col rounded-t-[28px] bg-[var(--md-sys-color-surface-container-low)] text-foreground sm:rounded-[28px]"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 py-3 pl-3 pr-5">
          <h2 className="text-lg font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="flex size-11 items-center justify-center rounded-full text-muted-foreground cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(20px+env(safe-area-inset-bottom,0px))]">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
