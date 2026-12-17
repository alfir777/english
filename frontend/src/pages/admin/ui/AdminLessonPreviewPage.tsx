import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import type { AdminLesson } from '@/entities/admin';
import { api } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import {
  EmptyState,
  ErrorView,
  Loading,
  Pill,
  WorkspaceHeading,
  panel,
} from '@/shared/ui';

export function AdminLessonPreviewPage() {
  const t = useUi();
  const { id } = useParams();
  const {
    data: lesson,
    error,
    isLoading,
  } = useQuery({
    queryKey: ['admin', 'lesson', id],
    queryFn: () => api<AdminLesson>(`/admin/lessons/${id}`),
  });
  if (isLoading) return <Loading />;
  if (error || !lesson) return <ErrorView message={error?.message} />;
  return (
    <div className="mx-auto max-w-5xl px-4 py-7 sm:px-6 lg:px-8">
      <Link
        to="/admin?section=lessons"
        className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-emerald-800 dark:text-emerald-300"
      >
        <ArrowLeft size={16} />
        {t('К материалам')}
      </Link>
      <WorkspaceHeading
        eyebrow={`${lesson.level} · ${t('Урок')} ${lesson.position}`}
        title={lesson.title}
        description={lesson.objective}
        action={
          <Pill
            tone={
              lesson.archived ? 'gray' : lesson.published ? 'green' : 'orange'
            }
          >
            {lesson.archived
              ? t('Архив')
              : lesson.published
                ? t('Опубликован')
                : t('Черновик')}
          </Pill>
        }
      />
      <section
        className={`${panel} divide-y divide-stone-100 dark:divide-slate-800`}
      >
        <div className="p-5 sm:p-6">
          <h2 className="text-sm font-semibold">{t('Теория')}</h2>
          <p className="mt-3 whitespace-pre-line text-sm leading-7 text-stone-700 dark:text-slate-200">
            {lesson.theory}
          </p>
        </div>
        <div className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
          <div>
            <h2 className="text-sm font-semibold">
              {t('Примеры для взрослых')}
            </h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-7">
              {lesson.adult_examples}
            </p>
          </div>
          <div>
            <h2 className="text-sm font-semibold">{t('Примеры для детей')}</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-7">
              {lesson.child_examples}
            </p>
          </div>
        </div>
        {lesson.homework && (
          <div className="p-5 sm:p-6">
            <h2 className="text-sm font-semibold">{t('Домашнее задание')}</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-7">
              {lesson.homework}
            </p>
          </div>
        )}
      </section>
      <section className="mt-7">
        <h2 className="mb-3 text-base font-semibold">{t('Упражнения')}</h2>
        {lesson.exercises.length ? (
          <div className={panel}>
            {lesson.exercises.map((exercise) => (
              <div
                key={exercise.id}
                className="border-b border-stone-100 px-5 py-4 last:border-b-0 dark:border-slate-800"
              >
                <p className="text-sm font-medium">
                  {exercise.position}. {exercise.prompt}
                </p>
                <p className="mt-2 text-sm text-stone-600 dark:text-slate-300">
                  {t('Ответ:')} {exercise.answer}
                </p>
                <p className="mt-1 text-xs text-stone-500 dark:text-slate-400">
                  {exercise.explanation}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title={t('Упражнений пока нет')} />
        )}
      </section>
    </div>
  );
}
