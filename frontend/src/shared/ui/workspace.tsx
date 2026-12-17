import { MoreHorizontal, X } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useUi } from '@/shared/i18n';
import { useDismissibleDetails } from './useDismissibleDetails';

export const panel =
  'rounded-xl border border-stone-200 bg-white dark:border-slate-800 dark:bg-slate-900';
export const tableWrap = `${panel} overflow-x-auto`;
export const table = 'w-full min-w-[640px] border-collapse text-left text-sm';
export const th =
  'border-b border-stone-200 bg-stone-50/80 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-stone-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400';
export const td =
  'border-b border-stone-100 px-4 py-3 align-middle text-stone-700 dark:border-slate-800 dark:text-slate-200';
export const quietButton =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
export const primaryButton =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-emerald-600 dark:hover:bg-emerald-500';

export function WorkspaceHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            {eyebrow}
          </p>
        )}
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-stone-950 dark:text-white sm:text-3xl">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-stone-500 dark:text-slate-400">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({
  title,
  text,
  action,
}: {
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50/60 px-6 py-10 text-center dark:border-slate-700 dark:bg-slate-900/40">
      <p className="font-semibold text-stone-800 dark:text-slate-100">
        {title}
      </p>
      {text && (
        <p className="mx-auto mt-1 max-w-md text-sm text-stone-500 dark:text-slate-400">
          {text}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ActionMenu({ children }: { children: ReactNode }) {
  const t = useUi();
  const ref = useDismissibleDetails();
  return (
    <details ref={ref} data-dismissible-menu className="group relative w-fit">
      <summary
        className="grid size-8 cursor-pointer list-none place-items-center rounded-lg text-stone-500 transition hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:text-slate-400 dark:hover:bg-slate-800"
        aria-label={t('Действия')}
      >
        <MoreHorizontal size={18} />
      </summary>
      <div className="absolute right-0 top-full z-20 mt-1 min-w-40 rounded-xl border border-stone-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900 [&>a]:block [&>a]:rounded-lg [&>a]:px-3 [&>a]:py-2 [&>a]:text-sm [&>a]:hover:bg-stone-100 dark:[&>a]:hover:bg-slate-800 [&>button]:block [&>button]:w-full [&>button]:rounded-lg [&>button]:px-3 [&>button]:py-2 [&>button]:text-left [&>button]:text-sm [&>button]:hover:bg-stone-100 dark:[&>button]:hover:bg-slate-800">
        {children}
      </div>
    </details>
  );
}

export function Drawer({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useUi();
  const ref = useRef<HTMLDialogElement>(null);
  const closingRef = useRef(false);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  function requestClose() {
    if (closingRef.current) return;
    closingRef.current = true;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onClose();
    } else {
      setClosing(true);
    }
  }

  return (
    <dialog
      ref={ref}
      data-closing={closing ? 'true' : undefined}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          requestClose();
        }
      }}
      onAnimationEnd={(event) => {
        if (
          event.target === event.currentTarget &&
          event.animationName === 'drawer-exit'
        ) {
          onClose();
        }
      }}
      className="workspace-drawer fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-xl border-l border-stone-200 bg-white p-0 text-stone-900 shadow-2xl backdrop:bg-slate-950/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4 dark:border-slate-800">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button
            type="button"
            onClick={requestClose}
            className="rounded-lg p-2 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:hover:bg-slate-800"
            aria-label={t('Закрыть')}
          >
            <X size={19} />
          </button>
        </div>
        <div className="overflow-y-auto p-6">{children}</div>
      </div>
    </dialog>
  );
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const t = useUi();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-stone-200 bg-white p-6 text-stone-900 shadow-2xl backdrop:bg-slate-950/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
    >
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-stone-600 dark:text-slate-300">
        {description}
      </p>
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" className={quietButton} onClick={onClose}>
          {t('Отмена')}
        </button>
        <button
          type="button"
          className="rounded-lg bg-rose-700 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-rose-800 focus-visible:outline-2 focus-visible:outline-rose-600"
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
