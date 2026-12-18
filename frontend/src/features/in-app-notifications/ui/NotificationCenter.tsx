import {
  Bell,
  CalendarCheck2,
  CalendarClock,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  MessageSquareMore,
  UserRoundPlus,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Session } from '@/entities/session';
import type { NotificationPage, NotificationItem } from '@/entities/notification';
import { api, mutate } from '@/shared/api';
import { useLanguage, useUi } from '@/shared/i18n';
import { useDismissibleDetails } from '@/shared/ui';

const pageSize = 8;

function timeAgo(value: string, language: 'ru' | 'en') {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  const units: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, 'second'], [60, 'minute'], [24, 'hour'], [7, 'day'], [5, 'week'], [12, 'month'],
  ];
  let amount = seconds;
  let unit: Intl.RelativeTimeFormatUnit = 'second';
  for (const [step, next] of units) {
    if (amount < step) break;
    amount = Math.floor(amount / step);
    unit = next;
  }
  return new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(-amount, unit);
}

function NotificationIcon({ type }: { type: string }) {
  if (type.startsWith('lesson_')) return <CalendarCheck2 size={17} />;
  if (type === 'invitation_accepted') return <UserRoundPlus size={17} />;
  if (type === 'homework_submitted') return <ClipboardCheck size={17} />;
  if (type === 'homework_feedback') return <MessageSquareMore size={17} />;
  return <CalendarClock size={17} />;
}

export function NotificationCenter({ session }: { session: Session }) {
  const t = useUi();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const client = useQueryClient();
  const menuRef = useDismissibleDetails();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [offset, setOffset] = useState(0);
  const count = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => api<{ count: number }>('/notifications/unread-count'),
    refetchInterval: 60_000,
  });
  const list = useQuery({
    queryKey: ['notifications', unreadOnly, offset],
    queryFn: () => api<NotificationPage>(`/notifications?offset=${offset}&limit=${pageSize}&unread_only=${unreadOnly}`),
  });
  const refresh = () => client.invalidateQueries({ queryKey: ['notifications'] });
  const markOne = useMutation({
    mutationFn: (id: number) => mutate(`/notifications/${id}/read`, session.csrf, {}),
    onSuccess: refresh,
  });
  const markAll = useMutation({
    mutationFn: () => mutate('/notifications/read-all', session.csrf, {}),
    onSuccess: refresh,
  });

  function openNotification(item: NotificationItem) {
    if (!item.read_at) markOne.mutate(item.id);
    menuRef.current?.removeAttribute('open');
    navigate(item.href);
  }

  const unreadCount = count.data?.count || 0;
  return (
    <details ref={menuRef} data-dismissible-menu className="group relative">
      <summary
        className="relative grid size-9 cursor-pointer list-none place-items-center rounded-full text-stone-600 transition hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:text-slate-300 dark:hover:bg-slate-800"
        aria-label={t('Уведомления')}
        aria-haspopup="dialog"
      >
        <Bell size={18} />
        {unreadCount > 0 && <span className="absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold leading-4 text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </summary>
      <section aria-label={t('Уведомления')} className="absolute right-0 z-50 mt-2 w-[min(25rem,calc(100vw-1rem))] rounded-2xl border border-stone-200 bg-white p-4 text-stone-900 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:p-5">
        <header className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">{t('Уведомления')}</h2>
          <button type="button" disabled={!unreadCount || markAll.isPending}
            onClick={() => markAll.mutate()}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-40 dark:text-emerald-300 dark:hover:bg-emerald-950/50">
            <CheckCheck size={14} />{t('Прочитать все')}
          </button>
        </header>
        <div className="mt-3 flex gap-4 border-b border-stone-200 text-sm dark:border-slate-700" role="tablist" aria-label={t('Фильтр уведомлений')}>
          <button type="button" role="tab" aria-selected={!unreadOnly} onClick={() => { setUnreadOnly(false); setOffset(0); }} className={`border-b-2 px-1 pb-2 ${!unreadOnly ? 'border-emerald-600 font-medium text-emerald-700 dark:text-emerald-300' : 'border-transparent text-stone-500 dark:text-slate-400'}`}>{t('Все')}</button>
          <button type="button" role="tab" aria-selected={unreadOnly} onClick={() => { setUnreadOnly(true); setOffset(0); }} className={`border-b-2 px-1 pb-2 ${unreadOnly ? 'border-emerald-600 font-medium text-emerald-700 dark:text-emerald-300' : 'border-transparent text-stone-500 dark:text-slate-400'}`}>{t('Непрочитанные')} ({unreadCount})</button>
        </div>
        {list.isLoading ? <p className="py-8 text-center text-sm text-stone-500">{t('Загрузка…')}</p> : list.error ? <p role="alert" className="py-6 text-sm text-rose-700 dark:text-rose-300">{list.error.message}</p> : list.data?.items.length ? <ul className="mt-3 grid max-h-[min(55vh,25rem)] gap-2 overflow-y-auto pr-0.5">
          {list.data.items.map((item) => <li key={item.id}>
            <button type="button" onClick={() => openNotification(item)} className={`relative flex w-full items-start gap-2.5 rounded-xl p-3 text-left transition hover:bg-emerald-50/80 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:hover:bg-slate-800 ${item.read_at ? '' : 'bg-emerald-50/60 dark:bg-emerald-950/25'}`}>
              <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${item.event_type.startsWith('lesson_') ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300' : item.event_type === 'invitation_accepted' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300' : 'bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300'}`}><NotificationIcon type={item.event_type} /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{item.title}</span>
                <span className="mt-0.5 block text-sm leading-5 text-stone-600 dark:text-slate-300">{item.body}</span>
                <span className="mt-1 block text-xs text-stone-500 dark:text-slate-400">{timeAgo(item.created_at, language)}</span>
              </span>
              {!item.read_at && <><span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-emerald-600" /><span className="sr-only">{t('Непрочитано')}</span></>}
            </button>
          </li>)}
        </ul> : <p className="py-9 text-center text-sm text-stone-500 dark:text-slate-400">{unreadOnly ? t('Непрочитанных уведомлений нет') : t('Пока нет уведомлений')}</p>}
        {list.data?.items.length ? <footer className="mt-3 flex items-center justify-between border-t border-stone-200 pt-3 dark:border-slate-700">
          <span className="text-xs text-stone-500 dark:text-slate-400">{list.data.total ? `${offset + 1}–${offset + list.data.items.length} / ${list.data.total}` : ''}</span>
          <span className="flex gap-1">
            <button type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - pageSize))} className="rounded-md p-1.5 hover:bg-stone-100 disabled:opacity-30 dark:hover:bg-slate-800" aria-label={t('Предыдущие уведомления')}><ChevronLeft size={16} /></button>
            <button type="button" disabled={!list.data.has_more} onClick={() => setOffset(offset + pageSize)} className="rounded-md p-1.5 hover:bg-stone-100 disabled:opacity-30 dark:hover:bg-slate-800" aria-label={t('Следующие уведомления')}><ChevronRight size={16} /></button>
          </span>
        </footer> : null}
      </section>
    </details>
  );
}
