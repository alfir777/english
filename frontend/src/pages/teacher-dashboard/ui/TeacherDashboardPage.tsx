import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Check,
  ChevronRight,
  GraduationCap,
  Search,
  Send,
} from 'lucide-react';
import type { Session } from '@/entities/session';
import type { Learner } from '@/entities/learner';
import type { Lesson } from '@/entities/lesson';
import type { Assignment } from '@/entities/assignment';
import type { TeacherData } from '@/entities/teacher';
import { useTeacherAction } from '@/features/teacher-management';
import { api } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import {
  EmptyState,
  ErrorView,
  Label,
  Loading,
  Message,
  Pill,
  WorkspaceHeading,
  field,
  panel,
  primaryButton,
  quietButton,
} from '@/shared/ui';

function progressTotal(learner: Learner) {
  return Object.values(learner.progress).reduce(
    (sum, item) => sum + item.passed,
    0,
  );
}

export function TeacherDashboardPage({ session }: { session: Session }) {
  const t = useUi();
  const [params, setParams] = useSearchParams();
  const { data, error, isLoading } = useQuery({
    queryKey: ['teacher'],
    queryFn: () => api<TeacherData>('/teacher'),
  });
  const { run, problem, message } = useTeacherAction(session);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [studentSearch, setStudentSearch] = useState('');
  const [materialSearch, setMaterialSearch] = useState('');
  const [level, setLevel] = useState('all');
  const rawView = params.get('view');
  const view =
    rawView === 'materials' || rawView === 'assignments'
      ? rawView
      : 'workspace';
  const setView = (next: 'workspace' | 'materials' | 'assignments') =>
    setParams(next === 'workspace' ? {} : { view: next });

  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorView message={error?.message} />;
  const teacherData = data;
  const selected =
    data.learners.find((item) => item.id === selectedId) || data.learners[0];
  const students = data.learners.filter((item) =>
    item.name.toLocaleLowerCase().includes(studentSearch.toLocaleLowerCase()),
  );
  const published = data.lessons.filter((item) => item.published);
  const materials = published
    .filter(
      (item) =>
        (level === 'all' || item.level === level) &&
        `${item.title} ${item.objective}`
          .toLocaleLowerCase()
          .includes(materialSearch.toLocaleLowerCase()),
    )
    .sort((a, b) => a.level.localeCompare(b.level) || a.position - b.position);
  const selectedAssignments = selected
    ? data.assignments.filter((item) => item.learner_id === selected.id)
    : [];

  function materialRow(lesson: Lesson, learner?: Learner) {
    const assigned =
      learner &&
      teacherData.assignments.some(
        (item) =>
          item.learner_id === learner.id && item.lesson_id === lesson.id,
      );
    const progress = learner?.progress[lesson.id];
    return (
      <div
        key={lesson.id}
        className="flex flex-wrap items-center gap-3 border-b border-stone-100 px-4 py-3 last:border-b-0 dark:border-slate-800 sm:flex-nowrap"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
          <BookOpen size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <p
            className="truncate text-sm font-medium text-stone-900 dark:text-white"
            title={lesson.title}
          >
            {lesson.title}
          </p>
          <p className="truncate text-xs text-stone-500 dark:text-slate-400">
            {lesson.level} · {t('Урок')} {lesson.position}
            {progress &&
              ` · ${progress.passed}/${progress.total} ${t('Упражнения').toLocaleLowerCase()}`}
          </p>
        </div>
        {learner && (
          <button
            type="button"
            className={quietButton}
            disabled={!!assigned}
            onClick={() =>
              run('/teacher/assignments', {
                learner_id: learner.id,
                lesson_id: lesson.id,
              })
            }
          >
            {assigned ? (
              <>
                <Check size={15} />
                {t('Назначен')}
              </>
            ) : (
              <>
                <Send size={15} />
                {t('Назначить')}
              </>
            )}
          </button>
        )}
      </div>
    );
  }

  function assignmentRow(assignment: Assignment) {
    const status = assignment.feedback
      ? t('С отзывом')
      : assignment.submission
        ? t('На проверке')
        : t('Ожидает ответа');
    return (
      <details
        key={assignment.id}
        className="group border-b border-stone-100 last:border-b-0 dark:border-slate-800"
      >
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-3 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:hover:bg-slate-800/50 sm:flex-nowrap">
          <span className="min-w-0 flex-1">
            <span
              className="block truncate text-sm font-medium"
              title={assignment.lesson_title}
            >
              {assignment.lesson_title}
            </span>
            <span className="block text-xs text-stone-500 dark:text-slate-400">
              {assignment.learner_name}
            </span>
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
            {status}
          </Pill>
          <ChevronRight
            size={16}
            className="text-stone-400 transition-transform group-open:rotate-90"
          />
        </summary>
        <div className="border-t border-stone-100 px-4 py-4 dark:border-slate-800">
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-slate-400">
            {t('Ответ ученика')}
          </p>
          <p className="mt-2 whitespace-pre-line text-sm text-stone-700 dark:text-slate-200">
            {assignment.submission || t('Ответ пока не отправлен.')}
          </p>
          <form
            className="mt-5 grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void run(
                `/teacher/assignments/${assignment.id}`,
                {
                  feedback: String(
                    new FormData(event.currentTarget).get('feedback') || '',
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
                defaultValue={assignment.feedback}
                rows={2}
                maxLength={5000}
              />
            </Label>
            <button
              type="submit"
              className={`${primaryButton} justify-self-start`}
            >
              {t('Сохранить отзыв')}
            </button>
          </form>
        </div>
      </details>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <WorkspaceHeading
        eyebrow={session.user?.name}
        title={t('Рабочий журнал')}
        description={t('Ученики, материалы и домашние задания в одном месте.')}
      />
      <Message error={problem} success={message} />
      <div className="mb-5 flex flex-wrap gap-2 border-b border-stone-200 pb-3 dark:border-slate-800 md:hidden">
        {(
          [
            ['workspace', t('Ученики')],
            ['materials', t('Материалы')],
            ['assignments', t('Задания')],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={view === key ? primaryButton : quietButton}
            onClick={() => setView(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[235px_minmax(0,1fr)]">
        <aside
          className={`${panel} h-fit overflow-hidden ${view !== 'workspace' ? 'hidden lg:block' : ''}`}
        >
          <div className="border-b border-stone-100 px-4 py-4 dark:border-slate-800">
            <h2 className="text-sm font-semibold">{t('Ученики')}</h2>
            <div className="relative mt-3">
              <Search
                size={15}
                className="absolute top-1/2 left-3 -translate-y-1/2 text-stone-400"
              />
              <input
                className={`${field} py-2 pl-9 text-sm`}
                aria-label={t('Поиск учеников')}
                placeholder={t('Поиск учеников')}
                value={studentSearch}
                onChange={(event) => setStudentSearch(event.target.value)}
              />
            </div>
          </div>
          <div className="max-h-[70vh] overflow-y-auto p-2">
            {students.length ? (
              students.map((student) => (
                <button
                  key={student.id}
                  type="button"
                  aria-current={
                    selected?.id === student.id ? 'true' : undefined
                  }
                  onClick={() => {
                    setSelectedId(student.id);
                    setView('workspace');
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition focus-visible:outline-2 focus-visible:outline-emerald-600 ${selected?.id === student.id ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-900/30 dark:text-emerald-100' : 'hover:bg-stone-50 dark:hover:bg-slate-800'}`}
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                    <GraduationCap size={16} />
                  </span>
                  <span className="min-w-0">
                    <span
                      className="block truncate text-sm font-medium"
                      title={student.name}
                    >
                      {student.name}
                    </span>
                    <span className="block text-xs text-stone-500 dark:text-slate-400">
                      {student.level}
                    </span>
                  </span>
                </button>
              ))
            ) : (
              <p className="px-3 py-4 text-sm text-stone-500 dark:text-slate-400">
                {data.learners.length
                  ? t('Ученики не найдены')
                  : t('Учеников пока нет.')}
              </p>
            )}
          </div>
        </aside>
        <div className="min-w-0 space-y-7">
          {view === 'workspace' &&
            (selected ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                      {t('Выбранный ученик')}
                    </p>
                    <h2 className="mt-1 text-xl font-semibold tracking-tight">
                      {selected.name}
                    </h2>
                    <p className="mt-1 text-sm text-stone-500 dark:text-slate-400">
                      {selected.level} · {t('Верных ответов:')}{' '}
                      {progressTotal(selected)}
                    </p>
                  </div>
                  <Pill>
                    {selected.role === 'child' ? t('Ребёнок') : t('Взрослый')}
                  </Pill>
                </div>
                <section>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h2 className="text-base font-semibold">
                      {t('Учебные материалы')}
                    </h2>
                    <button
                      type="button"
                      className="text-sm font-medium text-emerald-800 hover:underline dark:text-emerald-300"
                      onClick={() => setView('materials')}
                    >
                      {t('Все материалы')}
                    </button>
                  </div>
                  {published.length ? (
                    <div className={panel}>
                      {published
                        .slice(0, 6)
                        .map((lesson) => materialRow(lesson, selected))}
                    </div>
                  ) : (
                    <EmptyState title={t('Материалов пока нет')} />
                  )}
                </section>
                <section>
                  <h2 className="mb-3 text-base font-semibold">
                    {t('Домашние задания')}
                  </h2>
                  {selectedAssignments.length ? (
                    <div className={panel}>
                      {selectedAssignments.map(assignmentRow)}
                    </div>
                  ) : (
                    <EmptyState
                      title={t('Заданий пока нет.')}
                      text={t('Найдите материал выше и назначьте его ученику.')}
                    />
                  )}
                </section>
              </>
            ) : (
              <EmptyState
                title={t('Учеников пока нет.')}
                text={t('После подтверждения связи ученики появятся здесь.')}
              />
            ))}
          {view === 'materials' && (
            <section>
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">{t('Материалы')}</h2>
                  <p className="mt-1 text-sm text-stone-500 dark:text-slate-400">
                    {t('Доступные системные уроки для занятий.')}
                  </p>
                </div>
                {selected && <Pill>{selected.name}</Pill>}
              </div>
              <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_auto]">
                <div className="relative">
                  <Search
                    size={16}
                    className="absolute top-1/2 left-3 -translate-y-1/2 text-stone-400"
                  />
                  <input
                    className={`${field} pl-9`}
                    aria-label={t('Поиск материалов')}
                    placeholder={t('Поиск материалов')}
                    value={materialSearch}
                    onChange={(event) => setMaterialSearch(event.target.value)}
                  />
                </div>
                <select
                  className={field}
                  aria-label={t('Уровень')}
                  value={level}
                  onChange={(event) => setLevel(event.target.value)}
                >
                  <option value="all">{t('Все уровни')}</option>
                  <option>A1</option>
                  <option>A2</option>
                </select>
              </div>
              {materials.length ? (
                <div className={panel}>
                  {materials.map((lesson) => materialRow(lesson, selected))}
                </div>
              ) : (
                <EmptyState title={t('Материалы не найдены')} />
              )}
            </section>
          )}
          {view === 'assignments' && (
            <section>
              <h2 className="mb-4 text-lg font-semibold">
                {t('Домашние задания')}
              </h2>
              {data.assignments.length ? (
                <div className={panel}>
                  {data.assignments.map(assignmentRow)}
                </div>
              ) : (
                <EmptyState
                  title={t('Заданий пока нет.')}
                  text={t('Выберите ученика и назначьте материал из списка.')}
                />
              )}
            </section>
          )}
          {view === 'workspace' && data.reports.length > 0 && (
            <section>
              <h2 className="mb-3 text-base font-semibold">{t('Сообщения')}</h2>
              <div className={panel}>
                {data.reports.map((report) => (
                  <div
                    key={report.id}
                    className="border-b border-stone-100 px-4 py-3 last:border-b-0 dark:border-slate-800"
                  >
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {report.user_name}
                    </p>
                    <p className="mt-1 whitespace-pre-line text-sm">
                      {report.message}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
