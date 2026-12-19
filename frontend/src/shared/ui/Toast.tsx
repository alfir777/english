import { useEffect, useRef } from 'react';
import { Check, X } from 'lucide-react';
import { useUi } from '@/shared/i18n';

export function Toast({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss: () => void;
}) {
  const t = useUi();
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);
  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => dismissRef.current(), 3000);
    return () => window.clearTimeout(timeout);
  }, [message]);

  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[100] flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm font-medium text-stone-800 shadow-lg dark:border-emerald-900 dark:bg-slate-900 dark:text-slate-100"
    >
      <Check
        size={16}
        className="shrink-0 text-emerald-700 dark:text-emerald-400"
      />
      <span>{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t('Закрыть уведомление')}
        className="ml-2 rounded p-1 text-stone-500 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:text-slate-400 dark:hover:bg-slate-800"
      >
        <X size={14} />
      </button>
    </div>
  );
}
