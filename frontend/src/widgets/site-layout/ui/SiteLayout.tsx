import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, LogOut, Menu, X } from 'lucide-react';
import type { Session } from '@/entities/session';
import { AppearanceControls } from '@/features/preferences';
import { IssueReportForm } from '@/features/issue-report';
import { useLogout } from '@/features/session-logout';
import { useUi } from '@/shared/i18n';
import { btn, secondary } from '@/shared/ui';

export function SiteLayout({
  session,
  children,
  refresh,
}: {
  session: Session;
  children: ReactNode;
  refresh: () => void;
}) {
  const t = useUi();
  const logout = useLogout(session, refresh);
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  const links = [
    { href: '/#audiences', label: t('Возможности') },
    { href: '/#teacher', label: t('Преподавателям') },
    { href: '/#learning', label: t('Обучение') },
  ];
  const brand = (
    <>
      <span className="grid size-8 place-items-center rounded-lg bg-emerald-800 text-white">
        <BookOpen size={17} aria-hidden="true" />
      </span>
      <span>
        english
        <span className="text-emerald-600 dark:text-emerald-400">.jatu</span>
      </span>
    </>
  );
  const navLink =
    'text-sm font-medium text-stone-600 transition hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600 dark:text-slate-300 dark:hover:text-emerald-300';

  return (
    <div className="flex min-h-screen flex-col bg-[#f8f9f7] text-stone-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-5 lg:px-8">
          <Link
            to="/"
            onClick={closeMenu}
            aria-label="English JaTu"
            className="flex shrink-0 items-center gap-2 text-lg font-extrabold tracking-tight text-emerald-950 dark:text-emerald-100"
          >
            {brand}
          </Link>
          <nav
            className="hidden items-center gap-6 lg:flex"
            aria-label={t('Основная навигация')}
          >
            {links.map((item) => (
              <a key={item.href} href={item.href} className={navLink}>
                {item.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto hidden items-center gap-2 lg:flex">
            <AppearanceControls />
            {session.user ? (
              <>
                <Link to="/dashboard" className={secondary}>
                  {t('Кабинет')}
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className={secondary}
                  aria-label={t('Выйти')}
                >
                  <LogOut size={17} aria-hidden="true" />
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className={`${navLink} px-2`}>
                  {t('Войти')}
                </Link>
                {session.signup_open && (
                  <Link to="/register" className={btn}>
                    {t('Создать аккаунт')}
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                )}
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? t('Закрыть меню') : t('Открыть меню')}
            className="ml-auto rounded-lg p-2 focus-visible:outline-2 focus-visible:outline-emerald-600 lg:hidden"
          >
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
        {menuOpen && (
          <nav
            className="grid gap-1 border-t border-stone-200 p-4 dark:border-slate-800 lg:hidden"
            aria-label={t('Основная навигация')}
          >
            <AppearanceControls />
            {links.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={closeMenu}
                className={`${navLink} rounded-lg px-3 py-2`}
              >
                {item.label}
              </a>
            ))}
            {session.user ? (
              <>
                <Link
                  to="/dashboard"
                  onClick={closeMenu}
                  className={`${navLink} rounded-lg px-3 py-2`}
                >
                  {t('Кабинет')}
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className={`${navLink} rounded-lg px-3 py-2 text-left`}
                >
                  {t('Выйти')}
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={closeMenu}
                  className={`${navLink} rounded-lg px-3 py-2`}
                >
                  {t('Войти')}
                </Link>
                {session.signup_open && (
                  <Link
                    to="/register"
                    onClick={closeMenu}
                    className={`${navLink} rounded-lg px-3 py-2`}
                  >
                    {t('Создать аккаунт')}
                  </Link>
                )}
              </>
            )}
          </nav>
        )}
      </header>
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <footer className="border-t border-stone-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto grid max-w-7xl gap-6 px-5 py-8 md:grid-cols-[1fr_auto] lg:px-8">
          <div>
            <Link
              to="/"
              aria-label="English JaTu"
              className="inline-flex items-center gap-2 text-base font-extrabold tracking-tight text-emerald-950 dark:text-emerald-100"
            >
              {brand}
            </Link>
            <p className="mt-2 max-w-xs text-xs leading-5 text-stone-500 dark:text-slate-400">
              {t(
                'Платформа для изучения английского и работы преподавателей с учениками.',
              )}
            </p>
          </div>
          <nav
            className="flex flex-wrap items-start gap-x-5 gap-y-3 md:justify-end"
            aria-label={t('Навигация в подвале')}
          >
            {links.map((item) => (
              <a key={item.href} href={item.href} className={navLink}>
                {item.label}
              </a>
            ))}
            <Link
              to={session.user ? '/dashboard' : '/login'}
              className={navLink}
            >
              {session.user ? t('Кабинет') : t('Войти')}
            </Link>
            {!session.user && session.signup_open && (
              <Link to="/register" className={navLink}>
                {t('Регистрация')}
              </Link>
            )}
          </nav>
        </div>
        {session.user && session.user.role !== 'teacher' && (
          <div className="mx-auto max-w-7xl px-5 pb-5 lg:px-8">
            <IssueReportForm csrf={session.csrf} />
          </div>
        )}
        <div className="mx-auto max-w-7xl border-t border-stone-200 px-5 py-4 text-xs text-stone-500 dark:border-slate-800 dark:text-slate-400 lg:px-8">
          © {new Date().getFullYear()} English JaTu
        </div>
      </footer>
    </div>
  );
}
