import { useUi } from '@/shared/i18n';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  GraduationCap,
  Plus,
  Send,
  Users,
} from 'lucide-react';
import { api } from '@/shared/api';
import { Head, Pill, Message, Label, Loading, ErrorView } from '@/shared/ui';
import { btn, card, field, secondary } from '@/shared/ui';
import type { Session } from '@/entities/session';
import type { Progress } from '@/entities/lesson';
import type { TeacherData } from '@/entities/teacher';
import { useTeacherAction } from '@/features/teacher-management';

function countProgress(progress: Progress) {
  return Object.values(progress).reduce((n, x) => n + x.passed, 0);
}

export function TeacherDashboardPage({ session }: { session: Session }) {
  const t = useUi();
  const { data, error, isLoading } = useQuery({
    queryKey: ['teacher'],
    queryFn: () => api<TeacherData>('/teacher'),
  });
  const [tab, setTab] = useState<
    'overview' | 'lessons' | 'students' | 'assignments' | 'reports'
  >('overview');
  const { run, problem, message } = useTeacherAction(session);
  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorView message={(error as Error)?.message} />;
  const published = data.lessons.filter((l) => l.published);
  return (
    <div className="mx-auto max-w-7xl px-5 py-12 lg:px-8">
      <Head
        eyebrow={t('Кабинет преподавателя')}
        title={t('Здравствуйте, ${}', { value0: session.user?.name ?? '' })}
        text={t('Здесь всё, что нужно для занятий и обратной связи.')}
      />
      <div className="mb-8 flex gap-2 overflow-x-auto border-b border-stone-200 dark:border-slate-700 pb-3">
        {(
          [
            ['overview', t('Обзор')],
            ['lessons', t('Уроки')],
            ['students', t('Ученики')],
            ['assignments', t('Задания')],
            ['reports', t('Сообщения')],
          ] as const
        ).map(([key, name]) => (
          <button
            type="button"
            key={key}
            onClick={() => setTab(key)}
            className={`shrink-0 rounded-lg px-4 py-2 text-sm font-semibold ${tab === key ? 'bg-emerald-800 text-white' : 'text-stone-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900'}`}
          >
            {name}
          </button>
        ))}
      </div>
      <Message error={problem} success={message} />
      {tab === 'overview' && (
        <>
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              [BookOpen, t('Опубликовано уроков'), published.length],
              ...(session.user?.is_superuser ? [[Users, t('Регистраций'), data.registrations]] as const : []),
              [GraduationCap, t('Учеников'), data.learners.length],
              [CheckCircle2, t('Завершено уроков'), data.completed_lessons],
              [Send, t('Назначено заданий'), data.assignments.length],
            ].map(([Icon, label, value]) => {
              const I = Icon as typeof BookOpen;
              return (
                <div className={card} key={label as string}>
                  <span className="grid size-10 place-items-center rounded-xl bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300">
                    <I size={20} />
                  </span>
                  <strong className="mt-5 block text-3xl text-emerald-950 dark:text-emerald-100">
                    {value as number}
                  </strong>
                  <p className="text-sm text-stone-500 dark:text-slate-400">
                    {label as string}
                  </p>
                </div>
              );
            })}
          </div>
          {session.user?.is_superuser && <section
            className={`${card} mt-6 flex flex-wrap items-center justify-between gap-4`}
          >
            <div>
              <h2 className="font-bold text-emerald-950 dark:text-emerald-100">
                {t('Саморегистрация')}
              </h2>
              <p className="mt-1 text-sm text-stone-500 dark:text-slate-400">
                {t('Открывайте регистрацию после проверки условий запуска.')}
              </p>
            </div>
            <button
              type="button"
              className={data.signup_open ? secondary : btn}
              onClick={() =>
                run('/teacher/signup', { open: !data.signup_open }, 'PATCH')
              }
            >
              {data.signup_open
                ? t('Закрыть регистрацию')
                : t('Открыть регистрацию')}
            </button>
          </section>}
          <section className={`${card} mt-6`}>
            <h2 className="text-xl font-bold text-emerald-950 dark:text-emerald-100">
              {t('Назначить урок')}
            </h2>
            <form
              className="mt-5 grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                run('/teacher/assignments', {
                  learner_id: Number(f.get('learner_id')),
                  lesson_id: Number(f.get('lesson_id')),
                });
              }}
            >
              <Label title={t('Ученик')}>
                <select className={field} name="learner_id" required>
                  {data.learners.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </Label>
              <Label title={t('Урок')}>
                <select className={field} name="lesson_id" required>
                  {published.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.level} · {l.title}
                    </option>
                  ))}
                </select>
              </Label>
              <button
                type="submit"
                className={btn}
                disabled={!published.length || !data.learners.length}
              >
                {t('Назначить')}
              </button>
            </form>
          </section>
        </>
      )}
      {tab === 'lessons' && (
        <>
          {session.user?.is_superuser && <p className="mb-6 text-sm text-stone-600 dark:text-slate-300">
            {t(
              'Черновики видны только вам. Проверьте текст и задания, затем опубликуйте урок.',
            )}
          </p>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {data.lessons.map((l) => (
              session.user?.is_superuser ? <Link
                key={l.id}
                to={`/teacher/lessons/${l.id}`}
                className={`${card} group transition hover:border-emerald-300`}
              >
                <div className="flex justify-between">
                  <Pill>
                    {l.level} · {l.position}
                  </Pill>
                  <ChevronRight
                    size={18}
                    className="text-stone-400 dark:text-slate-500"
                  />
                </div>
                <h3 className="mt-5 font-bold text-emerald-950 dark:text-emerald-100">
                  {l.title}
                </h3>
                <div className="mt-4">
                  <Pill tone={l.published ? 'green' : 'gray'}>
                    {l.published ? t('Опубликован') : t('Черновик')}
                  </Pill>
                </div>
              </Link> : <div key={l.id} className={card}>
                <Pill>{l.level} · {l.position}</Pill>
                <h3 className="mt-5 font-bold text-emerald-950 dark:text-emerald-100">{l.title}</h3>
              </div>
            ))}
          </div>
          {session.user?.is_superuser && <details className={`${card} mt-8`}>
            <summary className="cursor-pointer font-bold text-emerald-950 dark:text-emerald-100">
              {t('Добавить новый урок')}
            </summary>
            <form
              className="mt-5 grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                run('/teacher/lessons', {
                  level: f.get('level'),
                  position: Number(f.get('position')),
                  title: f.get('title'),
                  objective: f.get('objective'),
                  theory: f.get('theory'),
                  adult_examples: f.get('adult_examples'),
                  child_examples: f.get('child_examples'),
                  homework: f.get('homework'),
                  published: false,
                });
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Label title={t('Уровень')}>
                  <select className={field} name="level">
                    <option>A1</option>
                    <option>A2</option>
                  </select>
                </Label>
                <Label title={t('Номер урока')}>
                  <input
                    className={field}
                    name="position"
                    type="number"
                    min="1"
                    required
                  />
                </Label>
              </div>
              <Label title={t('Название')}>
                <input className={field} name="title" required />
              </Label>
              <Label title={t('Цель')}>
                <textarea
                  className={field}
                  name="objective"
                  rows={2}
                  required
                />
              </Label>
              <Label title={t('Теория')}>
                <textarea className={field} name="theory" rows={4} required />
              </Label>
              <Label title={t('Примеры для взрослых')}>
                <textarea
                  className={field}
                  name="adult_examples"
                  rows={2}
                  required
                />
              </Label>
              <Label title={t('Примеры для детей')}>
                <textarea
                  className={field}
                  name="child_examples"
                  rows={2}
                  required
                />
              </Label>
              <Label title={t('Домашнее задание')}>
                <textarea className={field} name="homework" rows={2} />
              </Label>
              <button type="submit" className={btn}>
                <Plus size={16} /> {t('Создать черновик')}
              </button>
            </form>
          </details>}
        </>
      )}
      {tab === 'students' && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {data.learners.map((l) => (
            <div className={card} key={l.id}>
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300">
                  <GraduationCap />
                </span>
                <div>
                  <h3 className="font-bold">{l.name}</h3>
                  <p className="text-xs text-stone-500 dark:text-slate-400">
                    {l.role === 'child' ? t('Ребёнок') : t('Взрослый')} ·{' '}
                    {l.level}
                  </p>
                </div>
              </div>
              <p className="mt-5 border-t border-stone-100 dark:border-slate-800 pt-4 text-sm text-stone-600 dark:text-slate-300">
                {t('Верных ответов:')}{' '}
                <strong className="text-emerald-800 dark:text-emerald-300">
                  {countProgress(l.progress)}
                </strong>
              </p>
            </div>
          ))}
          {!data.learners.length && (
            <p className="text-stone-500 dark:text-slate-400">
              {t('Учеников пока нет.')}
            </p>
          )}
        </div>
      )}
      {tab === 'assignments' && (
        <div className="grid gap-5 md:grid-cols-2">
          {data.assignments.map((a) => (
            <div className={card} key={a.id}>
              <Pill tone="orange">{t('Домашнее задание')}</Pill>
              <h3 className="mt-4 text-lg font-bold text-emerald-950 dark:text-emerald-100">
                {a.learner_name} · {a.lesson_title}
              </h3>
              <div className="mt-4 rounded-xl bg-stone-50 dark:bg-slate-800 p-4 text-sm whitespace-pre-line text-stone-700 dark:text-slate-200">
                {a.submission || t('Ответ пока не отправлен.')}
              </div>
              <form
                className="mt-4 grid gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(
                    `/teacher/assignments/${a.id}`,
                    {
                      feedback: String(
                        new FormData(e.currentTarget).get('feedback') || '',
                      ),
                    },
                    'PATCH',
                  );
                }}
              >
                <Label title={t('Обратная связь')}>
                  <textarea
                    className={field}
                    name="feedback"
                    defaultValue={a.feedback}
                    rows={3}
                    maxLength={5000}
                  />
                </Label>
                <button type="submit" className={btn}>
                  {t('Сохранить отзыв')}
                </button>
              </form>
            </div>
          ))}
          {!data.assignments.length && (
            <p className="text-stone-500 dark:text-slate-400">
              {t('Заданий пока нет.')}
            </p>
          )}
        </div>
      )}
      {tab === 'reports' && (
        <div className="grid gap-4 md:grid-cols-2">
          {data.reports.map((report) => (
            <div className={card} key={report.id}>
              <p className="text-xs font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
                {report.user_name}
              </p>
              <p className="mt-3 whitespace-pre-line text-sm text-stone-700 dark:text-slate-200">
                {report.message}
              </p>
            </div>
          ))}
          {!data.reports.length && (
            <p className="text-stone-500 dark:text-slate-400">
              {t('Сообщений пока нет.')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
