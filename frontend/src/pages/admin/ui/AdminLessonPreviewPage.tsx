import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import type { AdminLesson } from '@/entities/admin'
import { api } from '@/shared/api'
import { useUi } from '@/shared/i18n'
import { ErrorView, Head, Loading, Pill } from '@/shared/ui'
import { card, secondary } from '@/shared/ui'

export function AdminLessonPreviewPage() {
  const t = useUi()
  const { id } = useParams()
  const { data: lesson, error, isLoading } = useQuery({
    queryKey: ['admin', 'lesson', id],
    queryFn: () => api<AdminLesson>(`/admin/lessons/${id}`),
  })
  if (isLoading) return <Loading/>
  if (error || !lesson) return <ErrorView message={error?.message}/>
  return <div className="mx-auto max-w-4xl px-5 py-12 lg:px-8">
    <Head eyebrow={t('Предпросмотр')} title={lesson.title} text={`${lesson.level} · ${lesson.position}`} extra={<Link to="/admin" className={secondary}>{t('К материалам')}</Link>}/>
    <section className={`${card} grid gap-5`}><Pill tone={lesson.archived ? 'gray' : lesson.published ? 'green' : 'orange'}>{lesson.archived ? t('Архив') : lesson.published ? t('Опубликован') : t('Черновик')}</Pill>
      <p>{lesson.objective}</p><div><h2 className="font-bold">{t('Теория')}</h2><p className="mt-2 whitespace-pre-line">{lesson.theory}</p></div>
      <div className="grid gap-5 md:grid-cols-2"><div><h2 className="font-bold">{t('Примеры для взрослых')}</h2><p className="mt-2 whitespace-pre-line">{lesson.adult_examples}</p></div><div><h2 className="font-bold">{t('Примеры для детей')}</h2><p className="mt-2 whitespace-pre-line">{lesson.child_examples}</p></div></div>
      <div><h2 className="font-bold">{t('Домашнее задание')}</h2><p className="mt-2 whitespace-pre-line">{lesson.homework}</p></div>
    </section>
    <section className="mt-8 grid gap-4"><h2 className="text-2xl font-bold">{t('Упражнения')}</h2>{lesson.exercises.map(exercise => <div key={exercise.id} className={card}><strong>{exercise.position}. {exercise.prompt}</strong><p className="mt-2 text-sm">{t('Ответ:')} {exercise.answer}</p><p className="mt-2 text-sm text-stone-500">{exercise.explanation}</p></div>)}</section>
  </div>
}
