import { BookOpen, ChevronDown, LogOut, Menu, X } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import type { Session } from '@/entities/session';
import { IssueReportForm } from '@/features/issue-report';
import { AppearanceControls } from '@/features/preferences';
import { NotificationCenter } from '@/features/in-app-notifications';
import { useLogout } from '@/features/session-logout';
import { mutate } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import { useDismissibleDetails } from '@/shared/ui';

type Item = { label: string; href: string };

export function WorkspaceLayout({
  session,
  refresh,
  children,
}: {
  session: Session;
  refresh: () => void;
  children: ReactNode;
}) {
  const t = useUi();
  const location = useLocation();
  const logout = useLogout(session, refresh);
  const query = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const [contextError, setContextError] = useState('');
  const accessMode = session.access_mode;
  const readOnlyPreview = accessMode?.type === 'teacher_preview';
  const profileMenuRef = useDismissibleDetails();
  const admin =
    location.pathname.startsWith('/admin') || !!session.user?.is_superuser;
  const role = session.user?.role;
  const localPreview = readOnlyPreview && role === 'teacher';
  const section =
    new URLSearchParams(location.search).get('section') || 'overview';
  const view = new URLSearchParams(location.search).get('view') || 'workspace';
  const adminItems: Item[] = [
    { label: t('Обзор'), href: '/admin?section=overview' },
    { label: t('Пользователи'), href: '/admin?section=users' },
    { label: t('Материалы'), href: '/admin?section=lessons' },
    { label: t('Журнал действий'), href: '/admin?section=audit' },
    { label: t('Сообщения'), href: '/admin?section=reports' },
    { label: t('Настройки платформы'), href: '/admin?section=settings' },
  ];
  const teacherItems: Item[] = [
    { label: t('Рабочий журнал'), href: '/dashboard' },
    { label: t('Расписание'), href: '/schedule' },
    { label: t('Настройки бронирования'), href: '/booking-settings' },
    { label: t('Материалы'), href: '/dashboard?view=materials' },
    { label: t('Задания'), href: '/dashboard?view=assignments' },
  ];
  const learnerItems: Item[] = [
    { label: t('Обучение'), href: '/dashboard' },
    { label: t('Мои занятия'), href: '/schedule' },
    { label: t('Записаться на занятие'), href: '/book-lesson' },
    { label: t('Домашние задания'), href: '/dashboard?view=assignments' },
  ];
  const previewLearnerItems = learnerItems.filter(
    (item) => item.href !== '/book-lesson',
  );
  const parentItems: Item[] = [
    { label: t('Мои дети'), href: '/dashboard' },
    { label: t('Расписание детей'), href: '/schedule' },
    { label: t('Записать ребёнка на занятие'), href: '/book-lesson' },
  ];
  const items = localPreview
    ? [{ label: t('Предпросмотр ученика'), href: '/student-preview' }]
    : admin
    ? adminItems
    : readOnlyPreview
      ? previewLearnerItems
    : role === 'teacher'
      ? teacherItems
      : role === 'parent'
        ? parentItems
        : learnerItems;
  const activeHref = localPreview
    ? '/student-preview'
    : admin
    ? location.pathname !== '/admin'
      ? '/admin?section=lessons'
      : `/admin?section=${section}`
    : location.pathname === '/booking-settings'
      ? '/booking-settings'
      : location.pathname === '/book-lesson'
        ? '/book-lesson'
        : location.pathname === '/schedule'
          ? '/schedule'
          : view === 'materials' || view === 'assignments'
            ? `/dashboard?view=${view}`
            : '/dashboard';
  const area = admin
    ? t('Администрирование')
    : localPreview
      ? t('Предпросмотр ученика')
    : role === 'teacher'
      ? t('Кабинет преподавателя')
      : role === 'parent'
        ? t('Кабинет родителя')
        : t('Личный кабинет');
  const activeLabel =
    items.find((item) => item.href === activeHref)?.label || area;

  async function exitAccessMode() {
    if (!accessMode) return;
    setContextError('');
    try {
      const endpoint = accessMode.type === 'admin_impersonation'
        ? '/admin/impersonation/exit'
        : '/teacher/preview/exit';
      await mutate(endpoint, session.csrf, {});
      query.clear();
      window.location.assign(
        accessMode.type === 'admin_impersonation' ? '/admin' : '/dashboard',
      );
    } catch (cause) {
      setContextError((cause as Error).message);
    }
  }

  function navItem(item: Item) {
    const active = item.href === activeHref;
    return (
      <Link
        key={item.href}
        to={item.href}
        onClick={() => setMenuOpen(false)}
        aria-current={active ? 'page' : undefined}
        className={`block rounded-lg px-3 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${active ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-900/30 dark:text-emerald-200' : 'text-stone-600 hover:bg-stone-100 hover:text-stone-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'}`}
      >
        {item.label}
      </Link>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8f9f7] text-stone-900 dark:bg-slate-950 dark:text-slate-100">
      {accessMode && (
        <div className={`sticky top-0 z-50 border-b px-4 py-2 sm:px-6 ${accessMode.type === 'admin_impersonation' ? 'border-amber-300 bg-amber-100 text-amber-950 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100' : 'border-sky-200 bg-sky-50 text-sky-950 dark:border-sky-900 dark:bg-sky-950/80 dark:text-sky-100'}`}>
          <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 text-sm">
              <p className="truncate font-semibold">
                {accessMode.type === 'admin_impersonation'
                  ? t('Вы вошли от имени ученика: ${}', { value0: accessMode.target_name })
                  : t('Предпросмотр кабинета ученика: ${}', { value0: accessMode.target_name })}
              </p>
              <p className="text-xs opacity-80">
                {accessMode.type === 'admin_impersonation'
                  ? t('Режим администратора · Impersonation')
                  : t('Только просмотр · Изменения заблокированы')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void exitAccessMode()}
              className="shrink-0 rounded-lg border border-current/30 px-3 py-2 text-xs font-semibold transition hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current dark:hover:bg-white/10"
            >
              {accessMode.type === 'admin_impersonation'
                ? t('Выйти из режима')
                : t('Вернуться в кабинет преподавателя')}
            </button>
          </div>
          {contextError && <p role="alert" className="mx-auto mt-1 max-w-screen-2xl text-xs">{contextError}</p>}
        </div>
      )}
      <header className={`sticky z-40 border-b border-stone-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 ${accessMode ? 'top-[60px]' : 'top-0'}`}>
        <div className="flex h-15 items-center gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            aria-label="english.jatu"
            className="flex shrink-0 items-center gap-2 text-base font-extrabold tracking-tight text-emerald-950 dark:text-emerald-100"
          >
            <span className="grid size-8 place-items-center rounded-lg bg-emerald-800 text-white">
              <BookOpen size={17} />
            </span>
            <span className="hidden sm:inline">
              english
              <span className="text-emerald-600 dark:text-emerald-400">
                .jatu
              </span>
            </span>
          </Link>
          <span
            aria-hidden="true"
            className="hidden text-stone-300 dark:text-slate-600 sm:inline"
          >
            /
          </span>
          <p className="hidden min-w-0 truncate text-sm font-medium text-stone-500 dark:text-slate-400 sm:block">
            {area}
            <span className="mx-2 text-stone-300 dark:text-slate-600">/</span>
            <span className="text-stone-900 dark:text-slate-100">
              {activeLabel}
            </span>
          </p>
          <div className="ml-auto flex items-center gap-2">
            {!readOnlyPreview && <NotificationCenter session={session} />}
            <AppearanceControls />
            {!accessMode && <details
              ref={profileMenuRef}
              data-dismissible-menu
              className="group relative hidden sm:block"
            >
              <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium transition hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:hover:bg-slate-800">
                <span className="grid size-8 place-items-center rounded-full bg-emerald-100 font-bold text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-200">
                  {session.user?.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden max-w-32 truncate lg:inline">
                  {session.user?.name}
                </span>
                <ChevronDown size={15} className="text-stone-400" />
              </summary>
              <div className="absolute right-0 mt-2 w-48 rounded-xl border border-stone-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                <p className="truncate px-3 py-2 text-xs text-stone-500 dark:text-slate-400">
                  {session.user?.name}
                </p>
                <button
                  type="button"
                  onClick={logout}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:hover:bg-slate-800"
                >
                  <LogOut size={16} />
                  {t('Выйти')}
                </button>
              </div>
            </details>}
            {!accessMode && <button
              type="button"
              className="rounded-lg p-2 focus-visible:outline-2 focus-visible:outline-emerald-600 md:hidden"
              aria-label={menuOpen ? t('Закрыть меню') : t('Открыть меню')}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>}
          </div>
        </div>
        {menuOpen && (
          <nav
            className="grid gap-1 border-t border-stone-200 p-3 dark:border-slate-800 md:hidden"
            aria-label={area}
          >
            {items.map(navItem)}
            {!accessMode && <button
              type="button"
              onClick={logout}
              className="rounded-lg px-3 py-2 text-left text-sm font-medium text-stone-600 dark:text-slate-300"
            >
              {t('Выйти')}
            </button>}
          </nav>
        )}
      </header>
      <div
        className={
          admin
            ? 'md:grid md:grid-cols-[210px_minmax(0,1fr)] lg:grid-cols-[230px_minmax(0,1fr)]'
            : ''
        }
      >
        {admin && (
          <aside className="sticky top-15 hidden h-[calc(100vh-3.75rem)] border-r border-stone-200 bg-white px-3 py-6 dark:border-slate-800 dark:bg-slate-900 md:block">
            <p className="px-3 pb-3 text-xs font-bold uppercase tracking-wider text-stone-400 dark:text-slate-500">
              {t('Администрирование')}
            </p>
            <nav className="grid gap-1" aria-label={t('Разделы админки')}>
              {items.map(navItem)}
            </nav>
          </aside>
        )}
        {!admin && (
          <nav
            className="hidden border-b border-stone-200 bg-white px-6 dark:border-slate-800 dark:bg-slate-900 md:flex md:gap-1 lg:px-8"
            aria-label={area}
          >
            {items.map((item) => (
              <Link
                key={item.href}
                to={item.href}
                aria-current={item.href === activeHref ? 'page' : undefined}
                className={`border-b-2 px-3 py-3 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-emerald-600 ${item.href === activeHref ? 'border-emerald-700 text-emerald-900 dark:border-emerald-400 dark:text-emerald-200' : 'border-transparent text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white'}`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        )}
        <main id="workspace-content" className="min-w-0">
          {children}
        </main>
      </div>
      {!admin && role !== 'teacher' && !readOnlyPreview && (
        <footer className="mx-auto max-w-6xl px-5 pb-8 pt-6 lg:px-8">
          <IssueReportForm csrf={session.csrf} />
        </footer>
      )}
    </div>
  );
}
