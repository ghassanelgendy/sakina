import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useGSAP } from '@gsap/react';
import { X } from 'lucide-react';
import { animateSheetOpen } from '../lib/motion';
import { useBackHandler } from '../lib/native';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex="0"]';

/** Bottom sheet on phones, centred dialog on wider screens. Closes with back, Escape, the scrim or the button. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const backdrop = useRef<HTMLDivElement | null>(null);
  const card = useRef<HTMLDivElement | null>(null);
  useBackHandler(true, onClose);
  useGSAP(() => animateSheetOpen(backdrop.current, card.current));

  // Focus moves into the sheet and returns to whatever opened it
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    card.current?.focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      onClose();
      return;
    }
    if (event.key !== 'Tab' || !card.current) return;
    const items = [...card.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent);
    const edge = event.shiftKey ? items[0] : items.at(-1);
    if (document.activeElement === edge || document.activeElement === card.current) {
      event.preventDefault();
      (event.shiftKey ? items.at(-1) : items[0])?.focus();
    }
  };

  return createPortal(
    <div
      ref={backdrop}
      dir="rtl"
      onClick={onClose}
      className="fixed inset-0 z-[10001] flex items-end justify-center bg-black/55 sm:items-center sm:p-4"
    >
      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
        className="flex max-h-[86dvh] w-full max-w-lg flex-col rounded-t-[28px] bg-[var(--md-sys-color-surface-container-low)] text-foreground outline-none sm:rounded-[28px]"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 py-3 pl-3 pr-5">
          <h2 className="text-lg font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="flex size-12 items-center justify-center rounded-full text-muted-foreground cursor-pointer"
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
