import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BookOpenCheck, Send } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import type { DashboardData } from '@/entities/learner';
import { LessonTile } from '@/entities/lesson';
import type { Session } from '@/entities/session';
import { useHomeworkSubmit } from '@/features/homework-submit';
import { UpcomingLessons } from '@/features/schedule';
import { ConnectionList } from '@/features/student-management';
import { api } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import {
  EmptyState,
  ErrorView,
  field,
  Label,
  Loading,
  Message,
  Pill,
  panel,
  primaryButton,
  WorkspaceHeading,
} from '@/shared/ui';

export function LearnerDashboardPage({
  session,
  readOnly = false,
}: {
  session: Session;
  readOnly?: boolean;
}) {
  const t = useUi();
  const [params] = useSearchParams();
  const assignmentsView = params.get('view') === 'assignments';
  const { data, error, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api<DashboardData>('/dashboard'),
  });
  const { submit: homework, message, problem } = useHomeworkSubmit(session);
  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorView message={(error as Error)?.message} />;
  const dashboard = data;

  const levels = [
    ...new Set(data.lessons.map((lesson) => lesson.level)),
  ].sort();
  const progress = Object.values(data.progress);
  const passed = progress.reduce((sum, item) => sum + item.passed, 0);
  const total = progress.reduce((sum, item) => sum + item.total, 0);
  const nextLesson = data.lessons.find((lesson) => {
    const item = data.progress[lesson.id];
    return !item?.total || item.passed < item.total;
  });

  function assignments() {
    return dashboard.assignments.length ? (
      <div className="grid gap-3">
        {dashboard.assignments.map((assignment) => (
          <section key={assignment.id} className={`${panel} p-4 sm:p-5`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <Link
                  to={`/lessons/${assignment.lesson_id}`}
                  className="font-semibold text-stone-900 hover:text-emerald-700 dark:text-white dark:hover:text-emerald-300"
                >
                  {assignment.lesson_title}
                </Link>
                <p className="mt-1 text-sm text-stone-500 dark:text-slate-400">
                  {assignment.homework}
                </p>
              </div>
              <Pill
                tone={
                  assignment.feedback
                    ? 'green'
                    : assignment.submission
                      ? 'orange'
                      : 'gray'
                }
              >
                {assignment.feedback
                  ? t('С отзывом')
                  : assignment.submission
                    ? t('На проверке')
                    : t('Ожидает ответа')}
              </Pill>
            </div>
            {readOnly ? (
              <div className="mt-4 rounded-lg bg-stone-50 p-3 text-sm dark:bg-slate-800">
                <p className="text-xs font-medium text-stone-500 dark:text-slate-400">
                  {t('Ответ ученика')}
                </p>
                <p className="mt-1 whitespace-pre-wrap">
                  {assignment.submission || t('Ответ ещё не отправлен')}
                </p>
                <p className="mt-2 text-xs text-stone-500 dark:text-slate-400">
                  {t('В режиме предпросмотра ответы нельзя изменять.')}
                </p>
              </div>
            ) : (
              <form
                onSubmit={(event) => homework(event, assignment.id)}
                className="mt-4 grid gap-3"
              >
                <Label title={t('Ваш ответ')}>
                  <textarea
                    className={field}
                    name="text"
                    rows={2}
                    maxLength={5000}
                    required
                    defaultValue={assignment.submission || ''}
                    placeholder={t('Напишите ответ здесь…')}
                  />
                </Label>
                <button
                  type="submit"
                  className={`${primaryButton} justify-self-start`}
                >
                  <Send size={15} />
                  {assignment.submission
                    ? t('Обновить ответ')
                    : t('Отправить ответ')}
                </button>
              </form>
            )}
            {assignment.feedback && (
              <p className="mt-4 border-t border-stone-100 pt-3 text-sm text-stone-700 dark:border-slate-800 dark:text-slate-200">
                <strong>{t('Преподаватель:')}</strong> {assignment.feedback}
              </p>
            )}
          </section>
        ))}
      </div>
    ) : (
      <EmptyState
        title={t('Заданий пока нет.')}
        text={t('Выберите урок ниже и начните самостоятельно.')}
      />
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-8">
      <WorkspaceHeading
        eyebrow={t('Личный кабинет')}
        title={t('Привет, ${}!', { value0: session.user?.name ?? '' })}
        description={t('Ваш следующий шаг в английском уже ждёт.')}
        action={<Pill>{session.user?.level}</Pill>}
      />
      <Message error={problem} success={message} />
      {!readOnly && session.user?.role === 'adult' && (
        <ConnectionList session={session} />
      )}
      <div className="mb-5">
        <UpcomingLessons audience="learner" />
      </div>
      {assignmentsView ? (
        <section>
          <h2 className="mb-4 text-lg font-semibold">
            {t('Домашние задания')}
          </h2>
          {assignments()}
        </section>
      ) : (
        <div className="space-y-7">
          <div className="grid gap-4 md:grid-cols-[minmax(0,1.5fr)_minmax(220px,1fr)]">
            <section className={`${panel} p-5 sm:p-6`}>
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                  <BookOpenCheck size={20} />
                </span>
                <div>
                  <p className="text-xs font-medium text-stone-500 dark:text-slate-400">
                    {t('Продолжить обучение')}
                  </p>
                  <h2 className="font-semibold">
                    {nextLesson
                      ? nextLesson.title
                      : t('Все доступные уроки пройдены')}
                  </h2>
                </div>
              </div>
              {nextLesson && (
                <>
                  <p className="mt-4 text-sm text-stone-500 dark:text-slate-400">
                    {nextLesson.level} · {t('Урок')} {nextLesson.position}
                  </p>
                  <Link
                    to={`/lessons/${nextLesson.id}`}
                    className={`${primaryButton} mt-4`}
                  >
                    {t('Открыть урок')}
                    <ArrowRight size={15} />
                  </Link>
                </>
              )}
            </section>
            <section className={`${panel} p-5 sm:p-6`}>
              <p className="text-sm font-medium text-stone-500 dark:text-slate-400">
                {t('Ваш прогресс')}
              </p>
              <p className="mt-2 text-2xl font-semibold">
                {passed}
                <span className="text-base font-normal text-stone-400">
                  {' '}
                  / {total}
                </span>
              </p>
              <p className="mt-1 text-xs text-stone-500 dark:text-slate-400">
                {t('Верных ответов в упражнениях:')}
              </p>
              <div className="mt-5 h-2 overflow-hidden rounded-full bg-stone-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-700 dark:bg-emerald-400"
                  style={{
                    width: `${total ? Math.min(100, Math.round((passed / total) * 100)) : 0}%`,
                  }}
                />
              </div>
            </section>
          </div>
          {data.assignments.length > 0 && (
            <section>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold">
                  {t('Домашние задания')}
                </h2>
                <Link
                  className="text-sm font-medium text-emerald-800 hover:underline dark:text-emerald-300"
                  to="/dashboard?view=assignments"
                >
                  {t('Все задания')}
                </Link>
              </div>
              <div className={panel}>
                {data.assignments.slice(0, 3).map((assignment) => (
                  <Link
                    key={assignment.id}
                    to="/dashboard?view=assignments"
                    className="flex items-center justify-between gap-3 border-b border-stone-100 px-4 py-3 text-sm last:border-b-0 hover:bg-stone-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                  >
                    <span className="min-w-0 truncate font-medium">
                      {assignment.lesson_title}
                    </span>
                    <Pill
                      tone={
                        assignment.feedback
                          ? 'green'
                          : assignment.submission
                            ? 'orange'
                            : 'gray'
                      }
                    >
                      {assignment.feedback
                        ? t('С отзывом')
                        : assignment.submission
                          ? t('На проверке')
                          : t('Ожидает ответа')}
                    </Pill>
                  </Link>
                ))}
              </div>
            </section>
          )}
          {levels.length ? (
            levels.map((level) => (
              <section key={level}>
                <div className="mb-3 flex items-baseline gap-3">
                  <h2 className="text-base font-semibold">
                    {t('Уровень')} {level}
                  </h2>
                  <span className="text-xs text-stone-500 dark:text-slate-400">
                    {
                      data.lessons.filter((lesson) => lesson.level === level)
                        .length
                    }{' '}
                    {t('урока')}
                  </span>
                </div>
                <div className={panel}>
                  {data.lessons
                    .filter((lesson) => lesson.level === level)
                    .map((lesson) => (
                      <LessonTile
                        key={lesson.id}
                        lesson={lesson}
                        progress={data.progress[lesson.id]}
                      />
                    ))}
                </div>
              </section>
            ))
          ) : (
            <EmptyState title={t('Материалов пока нет')} />
          )}
        </div>
      )}
    </div>
  );
}
