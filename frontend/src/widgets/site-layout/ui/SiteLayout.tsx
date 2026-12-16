import { useUi } from '@/shared/i18n'
import { useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { ArrowRight, BookOpen, LogOut, Menu, X } from 'lucide-react'
import { btn, secondary } from '@/shared/ui'
import type { Session } from '@/entities/session'
import { AppearanceControls } from '@/features/preferences'
import { useLogout } from '@/features/session-logout'
import { IssueReportForm } from '@/features/issue-report'

export function SiteLayout({ session, children, refresh }: { session: Session; children: ReactNode; refresh: () => void }) {
  const t = useUi()
  const [menu, setMenu] = useState(false)
  const logout = useLogout(session, refresh)
  return <div className="min-h-screen bg-[#f7f8f3] dark:bg-slate-950 text-stone-900 dark:text-slate-100">
    <header className="sticky top-0 z-30 border-b border-stone-200/80 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl"><div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-5 lg:px-8">
      <Link to="/" className="flex shrink-0 items-center gap-2.5 text-xl font-extrabold tracking-tight text-emerald-950 dark:text-emerald-100"><span className="grid size-9 place-items-center rounded-xl bg-emerald-800 text-white"><BookOpen size={19}/></span><span className="whitespace-nowrap">english<span className="text-emerald-600 dark:text-emerald-400">.jatu</span></span></Link>
      <nav className="hidden items-center gap-8 text-sm font-medium text-stone-600 dark:text-slate-300 md:flex"><NavLink to="/" className={({isActive}) => isActive ? 'text-emerald-800 dark:text-emerald-300' : 'hover:text-emerald-800 dark:hover:text-emerald-300'}>{t("Главная")}</NavLink>{session.user && <NavLink to="/dashboard" className={({isActive}) => isActive ? 'text-emerald-800 dark:text-emerald-300' : 'hover:text-emerald-800 dark:hover:text-emerald-300'}>{t("Кабинет")}</NavLink>}{session.user?.is_superuser && <NavLink to="/admin" className={({isActive}) => isActive ? 'text-emerald-800 dark:text-emerald-300' : 'hover:text-emerald-800 dark:hover:text-emerald-300'}>{t("Администрирование")}</NavLink>}</nav>
      <div className="hidden items-center gap-3 md:flex"><AppearanceControls/>{session.user ? <><span className="text-sm text-stone-500 dark:text-slate-400">{session.user.name}</span><button type="button" onClick={logout} className={secondary}><LogOut size={16}/> {t("Выйти")}</button></> : <><Link to="/login" className={secondary}>{t("Войти")}</Link>{session.signup_open && <Link to="/register" className={btn}>{t("Начать учиться")} <ArrowRight size={16}/></Link>}</>}</div>
      <button type="button" className="rounded-lg p-2 md:hidden" onClick={() => setMenu(!menu)} aria-label={t("Открыть меню")}>{menu ? <X/> : <Menu/>}</button>
    </div>{menu && <nav className="flex flex-col gap-3 border-t border-stone-100 dark:border-slate-800 p-5 text-sm md:hidden"><AppearanceControls/><Link to="/" onClick={() => setMenu(false)}>{t("Главная")}</Link>{session.user ? <><Link to="/dashboard" onClick={() => setMenu(false)}>{t("Кабинет")}</Link>{session.user.is_superuser && <Link to="/admin" onClick={() => setMenu(false)}>{t("Администрирование")}</Link>}<button type="button" className="text-left" onClick={logout}>{t("Выйти")}</button></> : <><Link to="/login" onClick={() => setMenu(false)}>{t("Войти")}</Link>{session.signup_open && <Link to="/register" onClick={() => setMenu(false)}>{t("Регистрация")}</Link>}</>}</nav>}</header>
    <main>{children}</main><footer className="mx-auto mt-24 max-w-7xl border-t border-stone-200 dark:border-slate-700 px-5 py-8 text-xs text-stone-500 dark:text-slate-400 lg:px-8"><div className="flex flex-wrap justify-between gap-3"><span>{t("© English JaTu · Учитесь с удовольствием")}</span></div>{session.user && session.user.role !== 'teacher' && <IssueReportForm csrf={session.csrf}/>}</footer>
  </div>
}
