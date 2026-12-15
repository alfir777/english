import { useUi } from '@/shared/i18n'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Sparkles } from 'lucide-react'
import { api } from '@/shared/api'
import { Pill, Loading, ErrorView } from '@/shared/ui'
import { card } from '@/shared/ui'
import { ExerciseCard } from '@/features/exercise-attempt'
import type { Session } from '@/entities/session'
import type { Lesson } from '@/entities/lesson'

export function LessonPage({ session }: { session: Session }) {
  const t = useUi()
  const { id } = useParams(); const query = useQueryClient(); const { data, error, isLoading } = useQuery({ queryKey: ['lesson', id], queryFn: () => api<Lesson>(`/lessons/${id}`) })
  if (isLoading) return <Loading/>; if (error || !data) return <ErrorView message={(error as Error)?.message}/>
  return <div className="mx-auto max-w-5xl px-5 py-12 lg:px-8"><Link to="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300"><ArrowLeft size={16}/> {t("К урокам")}</Link><div className="mt-9"><Pill>{data.level} {t("· Урок")} {data.position}</Pill><h1 className="mt-5 text-4xl font-bold tracking-tight text-emerald-950 dark:text-emerald-100 sm:text-5xl">{data.title}</h1><p className="mt-3 max-w-2xl text-lg text-stone-600 dark:text-slate-300">{data.objective}</p></div><section className={`${card} mt-10 bg-[#f0f5ea] dark:bg-slate-900`}><h2 className="text-2xl font-bold text-emerald-950 dark:text-emerald-100">{t("Разбираем тему")}</h2><p className="mt-4 whitespace-pre-line leading-8 text-stone-700 dark:text-slate-200">{data.theory}</p><div className="mt-8 rounded-xl bg-white/80 dark:bg-slate-800/80 p-5"><p className="text-xs font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">{t("Примеры")}</p><p className="mt-3 whitespace-pre-line leading-8 text-stone-700 dark:text-slate-200">{session.user?.role === 'child' ? data.child_examples : data.adult_examples}</p></div></section><section className="mt-12"><div className="mb-6 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300"><Sparkles size={20}/></span><h2 className="text-2xl font-bold text-emerald-950 dark:text-emerald-100">{t("Время практики")}</h2></div><div className="grid gap-5">{data.exercises.map(ex => session.user?.role === 'teacher' ? <div className={card} key={ex.id}><h3 className="font-bold">{ex.prompt}</h3><p className="mt-2 text-sm text-stone-600 dark:text-slate-300">{t("Ответ:")} {ex.answer}</p></div> : <ExerciseCard key={ex.id} exercise={ex} latest={data.latest?.[ex.id]} csrf={session.csrf} refresh={() => query.invalidateQueries({ queryKey: ['lesson', id] })}/>)}</div></section><section className={`${card} mt-10`}><p className="text-xs font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">{t("Домашнее задание")}</p><h2 className="mt-3 text-xl font-bold text-emerald-950 dark:text-emerald-100">{t("Закрепите результат")}</h2><p className="mt-3 text-stone-600 dark:text-slate-300">{data.homework}</p><p className="mt-4 text-sm text-stone-500 dark:text-slate-400">{t("Если преподаватель назначил урок, отправьте ответ через карточку задания в кабинете.")}</p></section></div>
}
