import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import type { AdminAuditEvent, AdminLesson, AdminUser } from '@/entities/admin'
import type { Session } from '@/entities/session'
import { useAdminAction } from '@/features/admin-management'
import { LessonCreateForm } from '@/features/lesson-edit'
import { api } from '@/shared/api'
import { useLanguage, useUi } from '@/shared/i18n'
import { ErrorView, Head, Label, Loading, Message, Pill } from '@/shared/ui'
import { btn, card, field, secondary } from '@/shared/ui'

type AdminTab = 'users' | 'lessons' | 'audit'

export function AdminPage({ session }: { session: Session }) {
  const t = useUi()
  const { language } = useLanguage()
  const [tab, setTab] = useState<AdminTab>('users')
  const [search, setSearch] = useState('')
  const [userPage, setUserPage] = useState(0)
  const [auditPage, setAuditPage] = useState(0)
  const { run, problem, message } = useAdminAction(session)
  const users = useQuery({
    queryKey: ['admin', 'users', search, userPage],
    queryFn: () => api<AdminUser[]>(`/admin/users?q=${encodeURIComponent(search)}&offset=${userPage * 50}`),
    enabled: tab === 'users',
  })
  const lessons = useQuery({
    queryKey: ['admin', 'lessons'],
    queryFn: () => api<AdminLesson[]>('/admin/lessons'),
    enabled: tab === 'lessons',
  })
  const audit = useQuery({
    queryKey: ['admin', 'audit', auditPage],
    queryFn: () => api<AdminAuditEvent[]>(`/admin/audit?offset=${auditPage * 50}`),
    enabled: tab === 'audit',
  })

  const roleLabel = (role: AdminUser['role']) => ({
    adult: t('Взрослый'), parent: t('Родитель'),
    child: t('Ребёнок'), teacher: t('Преподаватель'),
  })[role]
  const actionLabel = (action: string) => ({
    'user.created': t('Создан пользователь'),
    'user.updated': t('Изменён пользователь'),
    'lesson.created': t('Создан урок'),
    'lesson.updated': t('Изменён урок'),
    'lesson.status_changed': t('Изменён статус урока'),
    'lesson.deleted': t('Удалён урок'),
    'exercise.created': t('Создано упражнение'),
    'exercise.updated': t('Изменено упражнение'),
    'registration.changed': t('Изменена регистрация'),
  } as Record<string, string>)[action] || action
  const targetLabel = (type: string) => ({
    user: t('Пользователь'), lesson: t('Урок'),
    exercise: t('Упражнение'), setting: t('Настройка'),
  } as Record<string, string>)[type] || type

  return <div className="mx-auto max-w-7xl px-5 py-12 lg:px-8">
    <Head eyebrow={t('Администрирование')} title={t('Панель управления')} text={t('Пользователи, системные уроки и журнал действий.')}/>
    <nav className="mb-8 flex flex-wrap gap-2 border-b border-stone-200 pb-4 dark:border-slate-700" aria-label={t('Разделы админки')}>
      {([['users', t('Пользователи')], ['lessons', t('Материалы')], ['audit', t('Журнал действий')]] as const).map(([key, label]) =>
        <button key={key} type="button" aria-current={tab === key ? 'page' : undefined} className={tab === key ? btn : secondary} onClick={() => setTab(key)}>{label}</button>
      )}
    </nav>
    <Message error={problem} success={message}/>
    {tab === 'users' && <>
      <div className="mb-6 flex flex-wrap gap-3">
        <input className={`${field} max-w-md`} aria-label={t('Поиск пользователей')} placeholder={t('Поиск пользователей')} value={search} onChange={event => { setSearch(event.target.value); setUserPage(0) }}/>
        <button type="button" className={session.signup_open ? secondary : btn} onClick={() => run('/admin/registration', { open: !session.signup_open }, 'PATCH')}>
          {session.signup_open ? t('Закрыть регистрацию') : t('Открыть регистрацию')}
        </button>
      </div>
      <details className={card}>
        <summary className="cursor-pointer font-bold">{t('Создать пользователя')}</summary>
        <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={async event => {
          event.preventDefault()
          const form = event.currentTarget
          const values = new FormData(form)
          const result = await run<AdminUser>('/admin/users', {
            email: values.get('email'), name: values.get('name'),
            role: values.get('role'), password: values.get('password'),
          })
          if (result) form.reset()
        }}>
          <Label title={t('Email')}><input className={field} name="email" type="email" required/></Label>
          <Label title={t('Имя')}><input className={field} name="name" required/></Label>
          <Label title={t('Роль')}><select className={field} name="role"><option value="adult">{t('Взрослый')}</option><option value="parent">{t('Родитель')}</option><option value="teacher">{t('Преподаватель')}</option></select></Label>
          <Label title={t('Пароль')}><input className={field} name="password" type="password" minLength={12} autoComplete="new-password" required/></Label>
          <button type="submit" className={btn}>{t('Создать пользователя')}</button>
        </form>
      </details>
      {users.isLoading ? <Loading/> : users.error ? <ErrorView message={users.error.message}/> : <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {users.data?.map(user => <form key={user.id} className={`${card} grid gap-4`} onSubmit={event => {
          event.preventDefault()
          const values = new FormData(event.currentTarget)
          run(`/admin/users/${user.id}`, {
            name: values.get('name'), role: values.get('role'),
            is_blocked: values.get('is_blocked') === 'yes',
          }, 'PATCH')
        }}>
          <div className="flex items-center justify-between gap-3"><strong>#{user.id} · {user.email || user.username}</strong><Pill tone={user.is_blocked ? 'orange' : 'green'}>{user.is_superuser ? t('Администратор') : user.is_blocked ? t('Заблокирован') : t('Активен')}</Pill></div>
          <Label title={t('Имя')}><input className={field} name="name" defaultValue={user.name} required/></Label>
          <Label title={t('Роль')}><select className={field} name="role" defaultValue={user.role} disabled={user.is_superuser || user.role === 'child'}>
            {(['adult', 'parent', 'child', 'teacher'] as const).map(role => <option key={role} value={role}>{roleLabel(role)}</option>)}
          </select></Label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_blocked" value="yes" defaultChecked={user.is_blocked} disabled={user.is_superuser}/>{t('Заблокировать вход')}</label>
          <button type="submit" className={secondary}>{t('Сохранить')}</button>
        </form>)}
        {!users.data?.length && <p className="text-stone-500 dark:text-slate-400">{t('Пользователи не найдены')}</p>}
      </div>}
      <div className="mt-6 flex gap-3"><button type="button" className={secondary} disabled={userPage === 0} onClick={() => setUserPage(page => page - 1)}>{t('Назад')}</button><span className="self-center text-sm">{userPage + 1}</span><button type="button" className={secondary} disabled={(users.data?.length || 0) < 50} onClick={() => setUserPage(page => page + 1)}>{t('Далее')}</button></div>
    </>}
    {tab === 'lessons' && <>
      <LessonCreateForm onCreate={lesson => { run('/admin/lessons', lesson) }}/>
      {lessons.isLoading ? <Loading/> : lessons.error ? <ErrorView message={lessons.error.message}/> : <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {lessons.data?.map(lesson => <article key={lesson.id} className={`${card} flex flex-col gap-4`}>
          <div className="flex items-center justify-between gap-3"><Pill tone={lesson.archived ? 'gray' : lesson.published ? 'green' : 'orange'}>{lesson.archived ? t('Архив') : lesson.published ? t('Опубликован') : t('Черновик')}</Pill><span className="text-sm text-stone-500">{lesson.level} · {lesson.position}</span></div>
          <h2 className="text-lg font-bold">{lesson.title}</h2>
          <div className="mt-auto flex flex-wrap gap-2">
            <Link className={secondary} to={`/admin/lessons/${lesson.id}/preview`}>{t('Предпросмотр')}</Link>
            {!lesson.archived && <Link className={secondary} to={`/admin/lessons/${lesson.id}`}>{t('Редактировать')}</Link>}
            {!lesson.archived && !lesson.published && <button type="button" className={secondary} onClick={() => run(`/admin/lessons/${lesson.id}/status`, { status: 'published' }, 'PATCH')}>{t('Опубликовать')}</button>}
            {lesson.published && <button type="button" className={secondary} onClick={() => run(`/admin/lessons/${lesson.id}/status`, { status: 'draft' }, 'PATCH')}>{t('В черновики')}</button>}
            {!lesson.archived && <button type="button" className={secondary} onClick={() => run(`/admin/lessons/${lesson.id}/status`, { status: 'archived' }, 'PATCH')}>{t('В архив')}</button>}
            {lesson.archived && <button type="button" className={secondary} onClick={() => run(`/admin/lessons/${lesson.id}/status`, { status: 'draft' }, 'PATCH')}>{t('Восстановить')}</button>}
            {!lesson.published && <button type="button" className={secondary} onClick={() => { if (window.confirm(t('Удалить урок без истории?'))) run(`/admin/lessons/${lesson.id}`, {}, 'DELETE') }}>{t('Удалить')}</button>}
          </div>
        </article>)}
      </div>}
    </>}
    {tab === 'audit' && (audit.isLoading ? <Loading/> : audit.error ? <ErrorView message={audit.error.message}/> : <div className="grid gap-3">
      {audit.data?.map(event => <div key={event.id} className={card}>
        <div className="flex flex-wrap justify-between gap-2"><strong>{actionLabel(event.action)}</strong><time className="text-sm text-stone-500">{new Date(event.created_at).toLocaleString(language === 'ru' ? 'ru-RU' : 'en-US')}</time></div>
        <p className="mt-2 text-sm text-stone-600 dark:text-slate-300">{t('Администратор')} #{event.actor_id} · {targetLabel(event.target_type)} #{event.target_id}</p>
      </div>)}
      {!audit.data?.length && <p className="text-stone-500 dark:text-slate-400">{t('Записей пока нет')}</p>}
    <div className="flex gap-3"><button type="button" className={secondary} disabled={auditPage === 0} onClick={() => setAuditPage(page => page - 1)}>{t('Назад')}</button><span className="self-center text-sm">{auditPage + 1}</span><button type="button" className={secondary} disabled={(audit.data?.length || 0) < 50} onClick={() => setAuditPage(page => page + 1)}>{t('Далее')}</button></div>
    </div>)}
  </div>
}
