import { useUi } from '@/shared/i18n'
import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, LockKeyhole } from 'lucide-react'
import { mutate } from '@/shared/api'
import { Message, Label } from '@/shared/ui'
import { btn, card, field } from '@/shared/ui'
import type { Session, User } from '@/entities/session'

export function AuthForm({ session, mode, refresh }: { session: Session; mode: 'login' | 'register'; refresh: () => void }) {
  const t = useUi()
  const navigate = useNavigate(); const query = useQueryClient(); const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  if (session.user) return <Navigate to="/dashboard" replace />
  if (mode === 'register' && !session.signup_open) return <Navigate to="/" replace />
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(''); setBusy(true)
    const data = Object.fromEntries(new FormData(e.currentTarget))
    try { const result = await mutate<{user: User; csrf: string}>(mode === 'login' ? '/login' : '/register', session.csrf, data); query.setQueryData<Session>(['session'], { ...session, user: result.user, csrf: result.csrf }); navigate('/dashboard'); refresh() }
    catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  return <div className="mx-auto max-w-md px-5 py-16"><div className="mb-7 text-center"><span className="mx-auto grid size-13 place-items-center rounded-2xl bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300"><LockKeyhole/></span><h1 className="mt-5 text-3xl font-bold tracking-tight text-emerald-950 dark:text-emerald-100">{mode === 'login' ? t("С возвращением!") : t("Начните учиться")}</h1><p className="mt-2 text-sm text-stone-500 dark:text-slate-400">{mode === 'login' ? t("Войдите в свой учебный кабинет.") : t("Создайте аккаунт взрослого ученика или родителя.")}</p></div><form onSubmit={submit} className={`${card} grid gap-5`}><Message error={error}/>{mode === 'register' && <><Label title={t("Ваше имя")}><input className={field} name="name" required maxLength={120} autoComplete="name" placeholder={t("Как к вам обращаться")}/></Label><Label title={t("Я регистрируюсь как")}><select className={field} name="role"><option value="adult">{t("Взрослый ученик")}</option><option value="parent">{t("Родитель")}</option></select></Label></>}<Label title={mode === 'login' ? t("Email или логин ребёнка") : 'Email'}><input className={field} name={mode === 'login' ? 'identifier' : 'email'} type={mode === 'login' ? 'text' : 'email'} required autoComplete="username" placeholder="name@example.com"/></Label><Label title={t("Пароль")}><input className={field} name="password" type="password" required minLength={mode === 'register' ? 10 : undefined} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={t("Не менее 10 символов")}/></Label>{mode === 'login' && <Link className="text-right text-xs font-semibold text-emerald-800 dark:text-emerald-300" to="/forgot-password">{t("Забыли пароль?")}</Link>}<button type="submit" className={`${btn} w-full`} disabled={busy}>{busy ? t("Подождите…") : mode === 'login' ? t("Войти") : t("Создать аккаунт")} <ArrowRight size={17}/></button></form><p className="mt-6 text-center text-sm text-stone-600 dark:text-slate-300">{mode === 'login' ? <>{t("Нет аккаунта?")} <Link className="font-semibold text-emerald-800 dark:text-emerald-300" to="/register">{t("Зарегистрироваться")}</Link></> : <>{t("Уже учитесь?")} <Link className="font-semibold text-emerald-800 dark:text-emerald-300" to="/login">{t("Войти")}</Link></>}</p></div>
}
