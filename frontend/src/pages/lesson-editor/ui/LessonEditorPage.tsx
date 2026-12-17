import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import type { Lesson } from '@/entities/lesson';
import type { Session } from '@/entities/session';
import { ExerciseEditor, useLessonSave } from '@/features/lesson-edit';
import { api } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import {
  ErrorView,
  Label,
  Loading,
  Message,
  WorkspaceHeading,
  field,
  panel,
  primaryButton,
  quietButton,
} from '@/shared/ui';

export function LessonEditorPage({ session }: { session: Session }) {
  const t = useUi();
  const { id } = useParams();
  const lessonId = Number(id);
  const {
    data: lesson,
    error,
    isLoading,
  } = useQuery({
    queryKey: ['admin', 'lesson', lessonId],
    queryFn: () => api<Lesson>(`/admin/lessons/${lessonId}`),
  });
  const { save, problem, message } = useLessonSave(session);
  if (isLoading) return <Loading />;
  if (error || !lesson)
    return (
      <ErrorView message={(error as Error)?.message || t('Урок не найден')} />
    );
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
        eyebrow={t('${} · Урок ${}', {
          value0: lesson.level,
          value1: lesson.position,
        })}
        title={t('Редактировать урок')}
        description={t('Проверьте материалы перед публикацией.')}
        action={
          <Link
            className={quietButton}
            to={`/admin/lessons/${lesson.id}/preview`}
          >
            {t('Предпросмотр')}
          </Link>
        }
      />
      <Message error={problem} success={message} />
      {lesson.archived ? (
        <div className={`${panel} p-5`}>
          {t('Архивный урок можно восстановить в списке материалов.')}
        </div>
      ) : (
        <>
          <form
            key={lesson.id}
            className={`${panel} mt-5 grid gap-5 p-5 sm:p-6`}
            onSubmit={(event) => {
              event.preventDefault();
              const fields = new FormData(event.currentTarget);
              save(`/admin/lessons/${lesson.id}`, {
                title: fields.get('title'),
                objective: fields.get('objective'),
                theory: fields.get('theory'),
                adult_examples: fields.get('adult_examples'),
                child_examples: fields.get('child_examples'),
                homework: fields.get('homework'),
                published: fields.get('published') === 'yes',
              });
            }}
          >
            <Label title={t('Название')}>
              <input
                className={field}
                name="title"
                defaultValue={lesson.title}
                required
              />
            </Label>
            <Label title={t('Цель')}>
              <textarea
                className={field}
                name="objective"
                defaultValue={lesson.objective}
                rows={2}
                required
              />
            </Label>
            <Label title={t('Теория')}>
              <textarea
                className={field}
                name="theory"
                defaultValue={lesson.theory}
                rows={6}
                required
              />
            </Label>
            <div className="grid gap-5 md:grid-cols-2">
              <Label title={t('Примеры для взрослых')}>
                <textarea
                  className={field}
                  name="adult_examples"
                  defaultValue={lesson.adult_examples}
                  rows={4}
                  required
                />
              </Label>
              <Label title={t('Примеры для детей')}>
                <textarea
                  className={field}
                  name="child_examples"
                  defaultValue={lesson.child_examples}
                  rows={4}
                  required
                />
              </Label>
            </div>
            <Label title={t('Домашнее задание')}>
              <textarea
                className={field}
                name="homework"
                defaultValue={lesson.homework}
                rows={3}
              />
            </Label>
            <label className="flex items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                name="published"
                value="yes"
                defaultChecked={lesson.published}
                className="size-4 accent-emerald-700"
              />
              {t('Опубликовать урок после проверки')}
            </label>
            <button
              type="submit"
              className={`${primaryButton} justify-self-start`}
            >
              {t('Сохранить урок')}
            </button>
          </form>
          <section className="mt-10">
            <h2 className="mb-4 text-lg font-semibold">{t('Упражнения')}</h2>
            <div className="grid gap-5">
              {lesson.exercises.map((exercise) => (
                <ExerciseEditor
                  key={exercise.id}
                  exercise={exercise}
                  save={(payload) =>
                    save(`/admin/exercises/${exercise.id}`, payload)
                  }
                />
              ))}
            </div>
          </section>
          <section className="mt-10">
            <h2 className="mb-4 text-lg font-semibold">
              {t('Добавить упражнение')}
            </h2>
            <ExerciseEditor
              save={(payload) =>
                save(`/admin/lessons/${lesson.id}/exercises`, payload, 'POST')
              }
            />
          </section>
        </>
      )}
    </div>
  );
}
