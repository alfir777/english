import { useUi } from '@/shared/i18n';
import type { ReactNode } from 'react';

export function Message({
  error,
  success,
}: {
  error?: string;
  success?: string;
}) {
  if (!error && !success) return null;
  return (
    <div
      role={error ? 'alert' : 'status'}
      className={`rounded-xl px-4 py-3 text-sm ${error ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300' : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'}`}
    >
      {error || success}
    </div>
  );
}

export function Label({
  children,
  title,
}: {
  children: ReactNode;
  title: string;
}) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: The input is provided through children.
    <label className="grid gap-2 text-sm font-medium text-stone-700 dark:text-slate-200">
      <span>{title}</span>
      {children}
    </label>
  );
}

export function Pill({
  children,
  tone = 'green',
}: {
  children: ReactNode;
  tone?: 'green' | 'gray' | 'orange';
}) {
  const styles = {
    green:
      'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300',
    gray: 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300',
    orange:
      'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300',
  };
  return (
    <span
      className={`inline-flex w-fit items-center rounded-full px-3 py-1 text-xs font-semibold ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

export function Head({
  eyebrow,
  title,
  text,
  extra,
}: {
  eyebrow: string;
  title: string;
  text?: string;
  extra?: ReactNode;
}) {
  return (
    <div className="mb-9 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.2em] text-emerald-700 dark:text-emerald-400">
          {eyebrow}
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-emerald-950 dark:text-emerald-100 sm:text-5xl">
          {title}
        </h1>
        {text && (
          <p className="mt-3 text-stone-600 dark:text-slate-300">{text}</p>
        )}
      </div>
      {extra}
    </div>
  );
}

export function Loading() {
  const t = useUi();
  return (
    <div
      role="status"
      className="mx-auto max-w-6xl space-y-4 px-5 py-10 lg:px-8"
    >
      <span className="sr-only">{t('Загружаем…')}</span>
      <div className="h-7 w-48 rounded bg-stone-200 motion-safe:animate-pulse dark:bg-slate-800" />
      <div className="h-4 w-72 max-w-full rounded bg-stone-100 motion-safe:animate-pulse dark:bg-slate-800/70" />
      <div className="h-40 rounded-xl border border-stone-200 bg-white motion-safe:animate-pulse dark:border-slate-800 dark:bg-slate-900" />
    </div>
  );
}
export function ErrorView({ message }: { message?: string }) {
  const t = useUi();
  return (
    <div role="alert" className="mx-auto max-w-6xl px-5 py-12 lg:px-8">
      <h1 className="text-xl font-semibold text-stone-900 dark:text-slate-100">
        {t('Не получилось открыть страницу')}
      </h1>
      <p className="mt-2 text-sm text-stone-600 dark:text-slate-300">
        {message || t('Попробуйте обновить страницу.')}
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-4 rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:border-slate-700 dark:hover:bg-slate-800"
      >
        {t('Повторить')}
      </button>
    </div>
  );
}
