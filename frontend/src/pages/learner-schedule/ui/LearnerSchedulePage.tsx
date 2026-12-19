import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Clock3 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { ScheduleList } from '@/entities/schedule';
import type { Session } from '@/entities/session';
import { Select } from '@/shared/ui/Select';
import {
  CalendarTimeZoneSetting,
  dateTimeLabel,
  addDays,
  dateKey,
  initialTimeZone,
  timeZoneLabel,
} from '@/features/schedule';
import { api, mutate } from '@/shared/api';
import { useLanguage, useUi } from '@/shared/i18n';
import {
  EmptyState,
  ErrorView,
  Loading,
  ConfirmDialog,
  Message,
  WorkspaceHeading,
} from '@/shared/ui';

export function LearnerSchedulePage({
  session,
  readOnly = false,
}: {
  session: Session;
  readOnly?: boolean;
}) {
  const t = useUi();
  const { language } = useLanguage();
  const query = useQueryClient();
  const [searchParams] = useSearchParams();
  const parent = session.user?.role === 'parent';
  const [childId, setChildId] = useState(searchParams.get('child_id') || '');
  const [timeZone, setTimeZone] = useState(initialTimeZone);
  const [cancelId, setCancelId] = useState<number | null>(null);
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const [showPast, setShowPast] = useState(false);
  const today = dateKey(new Date(), timeZone);
  const historyFrom = addDays(today, -44);
  const children = useQuery({
    queryKey: ['parent-children'],
    queryFn: () => api<{ children: { id: number; name: string }[] }>('/parent'),
    enabled: parent,
  });
  const schedule = useQuery({
    queryKey: showPast
      ? ['learner-schedule-history', historyFrom, today, timeZone]
      : ['learner-schedule-upcoming', childId],
    queryFn: () =>
      showPast
        ? api<ScheduleList>(
            `/schedule?date_from=${historyFrom}&date_to=${today}&time_zone=${encodeURIComponent(timeZone)}`,
          )
        : api<ScheduleList>(
            `/schedule/upcoming?limit=20${parent && childId ? `&child_id=${childId}` : ''}`,
          ),
    enabled: !parent || !!childId,
  });
  const events = useMemo(() => schedule.data?.events || [], [schedule.data]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-7 sm:px-6 lg:px-8">
      <WorkspaceHeading
        eyebrow={session.user?.name}
        title={parent ? t('Расписание детей') : t('Мои занятия')}
        description={
          parent
            ? t('Просматривайте занятия детей и управляйте их записями.')
            : readOnly
              ? t('Расписание ученика в режиме просмотра.')
              : t(
                'Здесь показаны только ваши предстоящие занятия с преподавателем.',
                )
        }
      />
      <div className="mb-5 text-sm text-stone-500 dark:text-slate-400">
        <CalendarTimeZoneSetting
          timeZone={timeZone}
          onChange={setTimeZone}
          placement="bottom"
        />
      </div>
      {parent && (
        <div className="mb-4 grid max-w-sm gap-2 text-sm font-medium">
          <span>{t('Ученик')}</span>
          <Select
            ariaLabel={t('Выберите ребёнка')}
            value={childId}
            onValueChange={setChildId}
            options={(children.data?.children || []).map((child) => ({
              value: String(child.id),
              label: child.name,
            }))}
          />
          {!children.data?.children.length && !children.isLoading && (
            <span className="font-normal text-stone-500">
              {t('Профилей детей пока нет.')}
            </span>
          )}
        </div>
      )}
      <div className="mb-4 flex gap-2" role="tablist" aria-label={t('Занятия')}>
        <button
          type="button"
          role="tab"
          aria-selected={!showPast}
          onClick={() => setShowPast(false)}
          className={`rounded-lg px-3 py-2 text-sm ${!showPast ? 'bg-emerald-800 text-white' : 'text-stone-600 hover:bg-stone-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}
        >
          {t('Предстоящие')}
        </button>
        {!parent && (
          <button
            type="button"
            role="tab"
            aria-selected={showPast}
            onClick={() => setShowPast(true)}
            className={`rounded-lg px-3 py-2 text-sm ${showPast ? 'bg-emerald-800 text-white' : 'text-stone-600 hover:bg-stone-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}
          >
            {t('Прошедшие')}
          </button>
        )}
        {!showPast && !readOnly && (
          <Link
            to={`/book-lesson${parent ? `?child_id=${childId}` : ''}`}
            className="ml-auto rounded-lg bg-emerald-800 px-3 py-2 text-sm font-semibold text-white"
          >
            {parent
              ? t('Записать ребёнка на занятие')
              : t('Записаться на занятие')}
          </Link>
        )}
      </div>
      <Message error={problem} success={notice} />
      {schedule.isLoading ? (
        <Loading />
      ) : schedule.error ? (
        <ErrorView message={schedule.error.message} />
      ) : !events.length ? (
        <EmptyState
          title={
            showPast
              ? t('Прошедших занятий пока нет.')
              : t('Ближайших занятий пока нет.')
          }
          text={
            showPast
              ? t('Завершённые занятия появятся в истории.')
              : readOnly
                ? t('У этого ученика пока нет предстоящих занятий.')
                : t(
                  'Запишитесь самостоятельно или дождитесь занятия от преподавателя.',
                  )
          }
          action={
            !showPast && !readOnly ? (
              <Link
                to="/book-lesson"
                className="text-sm font-semibold text-emerald-800"
              >
                {t('Записаться на занятие')}
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {events.map((event) => (
            <div
              key={event.id}
              className="flex flex-wrap items-center gap-4 px-4 py-4 sm:px-5"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
                <CalendarDays size={19} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {event.title === 'lesson'
                    ? t('Английский язык')
                    : event.title}
                </p>
                <p className="mt-1 text-sm text-stone-500 dark:text-slate-400">
                  {t('Преподаватель')}: {event.teacher_name}
                </p>
              </div>
              <div className="text-sm sm:text-right">
                <p className="font-medium">
                  {dateTimeLabel(event.starts_at, timeZone, language)}
                </p>
                <p className="mt-1 flex items-center gap-1 text-stone-500 dark:text-slate-400 sm:justify-end">
                  <Clock3 size={13} />
                  {event.duration_minutes} {t('мин')} ·{' '}
                  {timeZoneLabel(timeZone, language)}
                </p>
              </div>
              {!showPast && !readOnly && (
                <div className="flex w-full items-center justify-end gap-3 sm:w-auto">
                  <Link
                    to={`/book-lesson?reschedule=${event.id}${parent ? `&child_id=${childId}&teacher_id=${event.teacher_id}` : ''}`}
                    className="text-sm font-medium text-emerald-800 hover:underline dark:text-emerald-300"
                  >
                    {t('Перенести')}
                  </Link>
                  <button
                    type="button"
                    onClick={() => setCancelId(event.id)}
                    className="text-sm font-medium text-rose-700 hover:underline dark:text-rose-300"
                  >
                    {t('Отменить')}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <Link
        to="/dashboard"
        className="mt-6 inline-block text-sm font-medium text-emerald-800 hover:underline dark:text-emerald-300"
      >
        {t('К обучению')}
      </Link>
      {!readOnly && cancelId !== null && (
        <ConfirmDialog
          title={t('Отменить занятие?')}
          description={t('Преподаватель получит уведомление об отмене.')}
          confirmLabel={t('Отменить занятие')}
          onClose={() => setCancelId(null)}
          onConfirm={() => {
            void mutate(
              `/schedule/booking/events/${cancelId}/cancel`,
              session.csrf,
              { child_id: parent ? Number(childId) : undefined },
            )
              .then(async () => {
                setNotice(t('Занятие отменено'));
                setProblem('');
                setCancelId(null);
                await query.invalidateQueries({
                  queryKey: ['learner-schedule-upcoming'],
                });
              })
              .catch((cause) => {
                setProblem((cause as Error).message);
                setCancelId(null);
              });
          }}
        />
      )}
    </div>
  );
}
