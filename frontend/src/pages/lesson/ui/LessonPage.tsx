import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import type { Session } from '@/entities/session';
import { ContentBlockView, type Lesson } from '@/entities/lesson';
import { ExerciseCard } from '@/features/exercise-attempt';
import { api } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import { ErrorView, Loading, Pill, WorkspaceHeading, panel } from '@/shared/ui';

export function LessonPage({
  session,
  readOnly = false,
}: {
  session: Session;
  readOnly?: boolean;
}) {
  const t = useUi();
  const { id } = useParams();
  const query = useQueryClient();
  const { data, error, isLoading } = useQuery({
    queryKey: ['lesson', id],
    queryFn: () => api<Lesson>(`/lessons/${id}`),
  });
  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorView message={(error as Error)?.message} />;
  function renderExercise(exercise: Lesson['exercises'][number], latest: Lesson['latest']) {
    return readOnly ? (
      <article className={`${panel} p-5`} key={exercise.id}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="font-semibold">{exercise.prompt}</h3>
          {latest?.[exercise.id] && <Pill tone={latest[exercise.id].correct ? 'green' : 'orange'}>{latest[exercise.id].correct ? t('Верно') : t('Ответ отправлен')}</Pill>}
        </div>
        {exercise.options.length > 0 && <ul className="grid gap-2 text-sm text-stone-600 dark:text-slate-300">{exercise.options.map((option) => <li key={option}>{option}</li>)}</ul>}
        {latest?.[exercise.id] && <p className="mt-3 text-sm text-stone-600 dark:text-slate-300">{t('Ответ ученика:')} {latest[exercise.id].response}</p>}
        <p className="mt-3 text-xs text-stone-500 dark:text-slate-400">{t('В режиме предпросмотра прогресс нельзя изменять.')}</p>
      </article>
    ) : session.user?.role === 'teacher' ? (
      <div className={`${panel} p-5`} key={exercise.id}><h3 className="font-medium">{exercise.prompt}</h3><p className="mt-2 text-sm text-stone-600 dark:text-slate-300">{t('Ответ:')} {exercise.answer}</p></div>
    ) : (
      <ExerciseCard key={exercise.id} exercise={exercise} latest={latest?.[exercise.id]} csrf={session.csrf} refresh={() => query.invalidateQueries({ queryKey: ['lesson', id] })} />
    );
  }
  return (
    <div className="mx-auto max-w-4xl px-4 py-7 sm:px-6 lg:px-8">
      <Link
        to="/dashboard"
        className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-emerald-800 dark:text-emerald-300"
      >
        <ArrowLeft size={16} />
        {t('К урокам')}
      </Link>
      <WorkspaceHeading
        eyebrow={`${data.level} · ${t('Урок')} ${data.position}`}
        title={data.title}
        description={data.objective}
        action={<Pill>{data.level}</Pill>}
      />
      <section className={`${panel} overflow-hidden`}>
        {(!data.content_blocks?.length && (data.theory || data.adult_examples || data.child_examples)) && <><div className="px-5 py-6 sm:px-7">
          <h2 className="text-base font-semibold">{t('Разбираем тему')}</h2>
          <p className="mt-4 whitespace-pre-line leading-7 text-stone-700 dark:text-slate-200">
            {data.theory}
          </p>
        </div>
        <div className="border-t border-stone-100 bg-emerald-50/50 px-5 py-5 dark:border-slate-800 dark:bg-emerald-950/20 sm:px-7">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
            {t('Примеры')}
          </p>
          <p className="mt-2 whitespace-pre-line leading-7 text-stone-700 dark:text-slate-200">
            {session.user?.role === 'child'
              ? data.child_examples
              : data.adult_examples}
          </p>
        </div>
        </>}
      </section>
      {!!data.content_blocks?.length && <section className="mt-6 grid gap-3">{data.content_blocks.map((block) => {
        const linked = typeof block.exercise_id === 'number' ? data.exercises.find((exercise) => exercise.id === block.exercise_id) : undefined;
        if (linked) return <div key={`exercise-${linked.id}`}>{renderExercise(linked, data.latest)}</div>;
        return <ContentBlockView key={`${block.type}-${JSON.stringify(block)}`} block={block} level={data.level} category={data.category} />;
      })}</section>}
      {data.exercises.some((exercise) => exercise.source_block_position == null) && <section className="mt-8">
        <h2 className="mb-4 text-lg font-semibold">{t('Время практики')}</h2>
        <div className="grid gap-3">
          {data.exercises.filter((exercise) => exercise.source_block_position == null).map((exercise) =>
            readOnly ? (
              <article className={`${panel} p-5`} key={exercise.id}>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 className="font-semibold">{exercise.prompt}</h3>
                  {data.latest?.[exercise.id] && (
                    <Pill tone={data.latest[exercise.id].correct ? 'green' : 'orange'}>
                      {data.latest[exercise.id].correct ? t('Верно') : t('Ответ отправлен')}
                    </Pill>
                  )}
                </div>
                {exercise.options.length > 0 && (
                  <ul className="grid gap-2 text-sm text-stone-600 dark:text-slate-300">
                    {exercise.options.map((option) => <li key={option}>{option}</li>)}
                  </ul>
                )}
                {data.latest?.[exercise.id] && (
                  <p className="mt-3 text-sm text-stone-600 dark:text-slate-300">
                    {t('Ответ ученика:')} {data.latest[exercise.id].response}
                  </p>
                )}
                <p className="mt-3 text-xs text-stone-500 dark:text-slate-400">
                  {t('В режиме предпросмотра прогресс нельзя изменять.')}
                </p>
              </article>
            ) : session.user?.role === 'teacher' ? (
              <div className={`${panel} p-5`} key={exercise.id}>
                <h3 className="font-medium">{exercise.prompt}</h3>
                <p className="mt-2 text-sm text-stone-600 dark:text-slate-300">
                  {t('Ответ:')} {exercise.answer}
                </p>
              </div>
            ) : (
              <ExerciseCard
                key={exercise.id}
                exercise={exercise}
                latest={data.latest?.[exercise.id]}
                csrf={session.csrf}
                refresh={() =>
                  query.invalidateQueries({ queryKey: ['lesson', id] })
                }
              />
            ),
          )}
        </div>
      </section>}
      {data.homework && (
        <section className={`${panel} mt-8 p-5 sm:p-7`}>
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
            {t('Домашнее задание')}
          </p>
          <p className="mt-3 whitespace-pre-line text-sm leading-7 text-stone-700 dark:text-slate-200">
            {data.homework}
          </p>
          <p className="mt-3 text-xs text-stone-500 dark:text-slate-400">
            {t(
              'Если преподаватель назначил урок, отправьте ответ через карточку задания в кабинете.',
            )}
          </p>
        </section>
      )}
    </div>
  );
}
