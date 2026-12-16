import { useUi } from '@/shared/i18n'
import type { ReactNode } from 'react'

export function Message({ error, success }: { error?: string; success?: string }) {
  if (!error && !success) return null
  return <div role="status" className={`rounded-xl px-4 py-3 text-sm ${error ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300' : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'}`}>{error || success}</div>
}

export function Label({ children, title }: { children: ReactNode; title: string }) {
  // biome-ignore lint/a11y/noLabelWithoutControl: The input is provided through children.
  return <label className="grid gap-2 text-sm font-medium text-stone-700 dark:text-slate-200"><span>{title}</span>{children}</label>
}

export function Pill({ children, tone = 'green' }: { children: ReactNode; tone?: 'green' | 'gray' | 'orange' }) {
  const styles = { green: 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300', gray: 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300', orange: 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300' }
  return <span className={`inline-flex w-fit items-center rounded-full px-3 py-1 text-xs font-semibold ${styles[tone]}`}>{children}</span>
}

export function Head({ eyebrow, title, text, extra }: { eyebrow: string; title: string; text?: string; extra?: ReactNode }) {
  return <div className="mb-9 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.2em] text-emerald-700 dark:text-emerald-400">{eyebrow}</p><h1 className="mt-3 text-4xl font-bold tracking-tight text-emerald-950 dark:text-emerald-100 sm:text-5xl">{title}</h1>{text && <p className="mt-3 text-stone-600 dark:text-slate-300">{text}</p>}</div>{extra}</div>
}

export function Loading() {
  const t = useUi(); return <div className="mx-auto max-w-7xl px-5 py-20 text-stone-500 dark:text-slate-400 lg:px-8">{t("Загружаем…")}</div> }
export function ErrorView({ message }: { message?: string }) {
  const t = useUi(); return <div className="mx-auto max-w-7xl px-5 py-20 lg:px-8"><h1 className="text-3xl font-bold text-emerald-950 dark:text-emerald-100">{t("Не получилось открыть страницу")}</h1><p className="mt-3 text-stone-600 dark:text-slate-300">{message || t("Попробуйте обновить страницу.")}</p></div> }
