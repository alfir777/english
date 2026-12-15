import { useUi } from '@/shared/i18n'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Send } from 'lucide-react'
import { api } from '@/shared/api'
import { Head, Pill, Message, Loading, ErrorView } from '@/shared/ui'
import { btn, card, field } from '@/shared/ui'
import { LessonTile } from '@/entities/lesson'
import { useHomeworkSubmit } from '@/features/homework-submit'
import type { Session } from '@/entities/session'
import type { DashboardData } from '@/entities/learner'

export function LearnerDashboardPage({ session }: { session: Session }) {
  const t = useUi()
  const { data, error, isLoading } = useQuery({ queryKey: ['dashboard'], queryFn: () => api<DashboardData>('/dashboard') })
  const { submit: homework, message, problem } = useHomeworkSubmit(session)
  if (isLoading) return <Loading/>; if (error || !data) return <ErrorView message={(error as Error)?.message}/>
  return <div className="mx-auto max-w-7xl px-5 py-12 lg:px-8"><Head eyebrow={t("Личный кабинет")} title={t("Привет, ${}!", {value0: session.user?.name ?? ''})} text={t("Ваш следующий шаг в английском уже ждёт.")} extra={<Pill>{session.user?.level}</Pill>}/><Message error={problem} success={message}/>
    <section className="mt-10"><h2 className="mb-5 text-2xl font-bold text-emerald-950 dark:text-emerald-100">{t("Задания от преподавателя")}</h2>{data.assignments.length ? <div className="grid gap-5 md:grid-cols-2">{data.assignments.map(a => <div className={card} key={a.id}><Pill tone="orange">{t("Домашнее задание")}</Pill><h3 className="mt-4 text-xl font-bold"><Link className="hover:text-emerald-700 dark:hover:text-emerald-400" to={`/lessons/${a.lesson_id}`}>{a.lesson_title}</Link></h3><p className="mt-2 text-sm text-stone-600 dark:text-slate-300">{a.homework}</p><form onSubmit={e => homework(e, a.id)} className="mt-5 grid gap-3"><textarea className={field} name="text" rows={3} maxLength={5000} required defaultValue={a.submission || ''} placeholder={t("Напишите ответ здесь…")}/><button type="submit" className={btn}><Send size={15}/> {t("Отправить ответ")}</button></form>{a.feedback && <p className="mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 p-4 text-sm text-emerald-900 dark:text-emerald-200"><strong>{t("Преподаватель:")}</strong> {a.feedback}</p>}</div>)}</div> : <div className={`${card} text-sm text-stone-600 dark:text-slate-300`}>{t("Пока нет назначенных заданий. Выберите урок ниже и начните самостоятельно.")}</div>}</section>
    {['A1','A2'].map(level => <section className="mt-12" key={level}><div className="mb-5 flex items-center gap-3"><h2 className="text-2xl font-bold text-emerald-950 dark:text-emerald-100">{t("Уровень")} {level}</h2><span className="text-sm text-stone-400 dark:text-slate-500">{data.lessons.filter(l => l.level === level).length} {t("урока")}</span></div><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{data.lessons.filter(l => l.level === level).map(lesson => <LessonTile key={lesson.id} lesson={lesson} progress={data.progress[lesson.id]}/>)}</div></section>)}
  </div>
}
