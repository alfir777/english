import { type FormEvent, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, LockKeyhole } from 'lucide-react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import type { Session, User } from '@/entities/session'
import { mutate } from '@/shared/api'
import { useUi } from '@/shared/i18n'
import { Label, Message, btn, card, field } from '@/shared/ui'
import { RoleSelection } from './RoleSelection'

type RegistrationRole = 'adult' | 'parent' | 'teacher'

function registrationRole(value: string | null): RegistrationRole | null {
  return value === 'adult' || value === 'parent' || value === 'teacher' ? value : null
}

export function AuthForm({ session, mode, refresh }: {
  session: Session
  mode: 'login' | 'register'
  refresh: () => void
}) {
  const t = useUi()
  const navigate = useNavigate()
  const query = useQueryClient()
  const [searchParams] = useSearchParams()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const role = registrationRole(searchParams.get('role'))

  if (session.user) return <Navigate to="/dashboard" replace />
  if (mode === 'register' && !session.signup_open) return <Navigate to="/" replace />
  if (mode === 'register' && !role) return <RoleSelection />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const data = Object.fromEntries(new FormData(event.currentTarget))
    try {
      const result = await mutate<{ user: User; csrf: string }>(
        mode === 'login' ? '/login' : '/register', session.csrf, data,
      )
      query.setQueryData<Session>(['session'], { ...session, user: result.user, csrf: result.csrf })
      navigate('/dashboard')
      refresh()
    } catch (cause) {
      setError((cause as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const roleTitles = {
    adult: t('Начните учиться'),
    parent: t('Кабинет родителя'),
    teacher: t('Кабинет преподавателя'),
  }
  const roleNames = {
    adult: t('Ученик'),
    parent: t('Родитель'),
    teacher: t('Преподаватель'),
  }

  return <div className="mx-auto max-w-lg px-5 py-16 sm:py-20">
    {mode === 'register' && <Link className="mb-9 inline-flex items-center gap-2 rounded-lg text-sm font-semibold text-emerald-800 outline-none transition hover:text-emerald-950 focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-4 dark:text-emerald-300 dark:hover:text-emerald-100" to="/register"><ArrowLeft size={17} /> {t('Выбрать другую роль')}</Link>}
    <div className="mb-7 text-center">
      {mode === 'login' && <span className="mx-auto grid size-13 place-items-center rounded-2xl bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300"><LockKeyhole /></span>}
      {mode === 'register' && role && <p className="text-xs font-bold uppercase tracking-[.2em] text-emerald-700 dark:text-emerald-400">{roleNames[role]}</p>}
      <h1 className="mt-5 text-3xl font-bold tracking-tight text-emerald-950 dark:text-emerald-100">{mode === 'login' ? t('С возвращением!') : role && roleTitles[role]}</h1>
      <p className="mt-2 text-sm text-stone-500 dark:text-slate-400">{mode === 'login' ? t('Войдите в свой учебный кабинет.') : t('Заполните данные, чтобы создать аккаунт.')}</p>
    </div>
    <form onSubmit={submit} className={`${card} grid gap-5`}>
      <Message error={error} />
      {mode === 'register' && <>
        <input type="hidden" name="role" value={role || ''} />
        <Label title={t('Ваше имя')}><input className={field} name="name" required maxLength={120} autoComplete="name" placeholder={t('Как к вам обращаться')} /></Label>
      </>}
      <Label title={mode === 'login' ? t('Email или логин ребёнка') : 'Email'}><input className={field} name={mode === 'login' ? 'identifier' : 'email'} type={mode === 'login' ? 'text' : 'email'} required autoComplete={mode === 'login' ? 'username' : 'email'} placeholder="name@example.com" /></Label>
      <Label title={t('Пароль')}><input className={field} name="password" type="password" required minLength={mode === 'register' ? 10 : undefined} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={t('Не менее 10 символов')} /></Label>
      {mode === 'login' && <Link className="text-right text-xs font-semibold text-emerald-800 dark:text-emerald-300" to="/forgot-password">{t('Забыли пароль?')}</Link>}
      <button type="submit" className={`${btn} w-full`} disabled={busy}>{busy ? t('Подождите…') : mode === 'login' ? t('Войти') : t('Создать аккаунт')} <ArrowRight size={17} /></button>
    </form>
    <p className="mt-6 text-center text-sm text-stone-600 dark:text-slate-300">{mode === 'login' ? <>{t('Нет аккаунта?')} <Link className="font-semibold text-emerald-800 dark:text-emerald-300" to="/register">{t('Зарегистрироваться')}</Link></> : <>{t('Уже учитесь?')} <Link className="font-semibold text-emerald-800 dark:text-emerald-300" to="/login">{t('Войти')}</Link></>}</p>
  </div>
}
