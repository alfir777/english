import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { createPortal } from 'react-dom';

type Position = { top: number; left: number; width: number; maxHeight: number };

export function AnchoredPopover({
  anchorRef,
  open,
  onClose,
  width = 300,
  height = 340,
  children,
  className = '',
  label,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  width?: number;
  height?: number;
  children: ReactNode;
  className?: string;
  label: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<Position | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = anchorRef.current?.getBoundingClientRect();
      if (!rect) return;
      const actualWidth = Math.min(width, window.innerWidth - 16);
      const left = Math.min(
        Math.max(8, rect.left),
        window.innerWidth - actualWidth - 8,
      );
      const below = window.innerHeight - rect.bottom - 8;
      const above = rect.top - 8;
      const useAbove = below < height && above > below;
      const maxHeight = Math.max(
        80,
        Math.min(height, useAbove ? above : below),
      );
      setPosition({
        top: useAbove ? Math.max(8, rect.top - maxHeight - 6) : rect.bottom + 6,
        left,
        width: actualWidth,
        maxHeight,
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !anchorRef.current?.contains(target) &&
        !panelRef.current?.contains(target)
      ) {
        onClose();
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        const anchor = anchorRef.current;
        const target = anchor?.matches('input, button')
          ? anchor
          : anchor?.querySelector<HTMLElement>('input, button');
        target?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [anchorRef, height, onClose, open, width]);

  if (!open || !position) return null;
  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-label={label}
      data-state="open"
      className={`select-popover z-[90] overflow-y-auto rounded-xl border border-stone-200 bg-white p-2 shadow-xl shadow-stone-900/10 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/30 ${className}`}
      style={{
        position: 'fixed',
        top: position.top,
        left: position.left,
        width: position.width,
        maxHeight: position.maxHeight,
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
