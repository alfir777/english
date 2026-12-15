import { useUi } from '@/shared/i18n'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { api } from '@/shared/api'
import { Head, Message, Label, Loading, ErrorView } from '@/shared/ui'
import { btn, card, field } from '@/shared/ui'
import { ExerciseEditor, useLessonSave } from '@/features/lesson-edit'
import type { Session } from '@/entities/session'
import type { TeacherData } from '@/entities/teacher'

export function LessonEditorPage({ session }: { session: Session }) {
  const t = useUi()
  const { id } = useParams(); const { data, error, isLoading } = useQuery({ queryKey: ['teacher'], queryFn: () => api<TeacherData>('/teacher') })
  const lesson = data?.lessons.find(l => l.id === Number(id))
  const { save, problem, message } = useLessonSave(session)
  if (isLoading) return <Loading/>; if (error || !lesson) return <ErrorView message={(error as Error)?.message || t("Урок не найден")}/>
  return <div className="mx-auto max-w-4xl px-5 py-12 lg:px-8"><Link to="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300"><ArrowLeft size={16}/> {t("Кабинет преподавателя")}</Link><Head eyebrow={t("${} · Урок ${}", {value0: lesson.level, value1: lesson.position})} title={t("Редактировать урок")} text={t("Проверьте материалы перед публикацией.")}/><Message error={problem} success={message}/><form key={lesson.id} className={`${card} mt-7 grid gap-5`} onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); save(`/teacher/lessons/${lesson.id}`, { title: f.get('title'), objective: f.get('objective'), theory: f.get('theory'), adult_examples: f.get('adult_examples'), child_examples: f.get('child_examples'), homework: f.get('homework'), published: f.get('published') === 'yes' }) }}><Label title={t("Название")}><input className={field} name="title" defaultValue={lesson.title} required/></Label><Label title={t("Цель")}><textarea className={field} name="objective" defaultValue={lesson.objective} rows={2} required/></Label><Label title={t("Теория")}><textarea className={field} name="theory" defaultValue={lesson.theory} rows={6} required/></Label><div className="grid gap-5 md:grid-cols-2"><Label title={t("Примеры для взрослых")}><textarea className={field} name="adult_examples" defaultValue={lesson.adult_examples} rows={4} required/></Label><Label title={t("Примеры для детей")}><textarea className={field} name="child_examples" defaultValue={lesson.child_examples} rows={4} required/></Label></div><Label title={t("Домашнее задание")}><textarea className={field} name="homework" defaultValue={lesson.homework} rows={3}/></Label><label className="flex items-center gap-3 text-sm font-medium"><input type="checkbox" name="published" value="yes" defaultChecked={lesson.published} className="size-4 accent-emerald-700"/> {t("Опубликовать урок после проверки")}</label><button type="submit" className={btn}>{t("Сохранить урок")}</button></form><section className="mt-10"><h2 className="mb-5 text-2xl font-bold text-emerald-950 dark:text-emerald-100">{t("Упражнения")}</h2><div className="grid gap-5">{lesson.exercises.map(ex => <ExerciseEditor key={ex.id} exercise={ex} save={payload => save(`/teacher/exercises/${ex.id}`, payload)}/>)}</div></section><section className="mt-10"><h2 className="mb-5 text-2xl font-bold text-emerald-950 dark:text-emerald-100">{t("Добавить упражнение")}</h2><ExerciseEditor save={payload => save(`/teacher/lessons/${lesson.id}/exercises`, payload, 'POST')}/></section></div>
}
