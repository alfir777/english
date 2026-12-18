import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Clock3 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { ScheduleList } from '@/entities/schedule';
import type { Session } from '@/entities/session';
import {
  CalendarTimeZoneSetting,
  dateTimeLabel,
  initialTimeZone,
} from '@/features/schedule';
import { api } from '@/shared/api';
import { useLanguage, useUi } from '@/shared/i18n';
import {
  EmptyState,
  ErrorView,
  Loading,
  WorkspaceHeading,
} from '@/shared/ui';

export function LearnerSchedulePage({ session }: { session: Session }) {
  const t = useUi();
  const { language } = useLanguage();
  const [timeZone, setTimeZone] = useState(initialTimeZone);
  const schedule = useQuery({
    queryKey: ['learner-schedule-upcoming'],
    queryFn: () => api<ScheduleList>('/schedule/upcoming?limit=20'),
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-7 sm:px-6 lg:px-8">
      <WorkspaceHeading
        eyebrow={session.user?.name}
        title={t('Мои занятия')}
        description={t(
          'Здесь показаны только ваши предстоящие занятия с преподавателем.',
        )}
      />
      <div className="mb-5 text-sm text-stone-500 dark:text-slate-400">
        <CalendarTimeZoneSetting timeZone={timeZone} onChange={setTimeZone} placement="bottom" />
      </div>
      {schedule.isLoading ? (
        <Loading />
      ) : schedule.error ? (
        <ErrorView message={schedule.error.message} />
      ) : !schedule.data?.events.length ? (
        <EmptyState
          title={t('Ближайших занятий пока нет.')}
          text={t('Когда преподаватель назначит занятие, оно появится здесь.')}
        />
      ) : (
        <div className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {schedule.data.events.map((event) => (
            <div
              key={event.id}
              className="flex flex-wrap items-center gap-4 px-4 py-4 sm:px-5"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
                <CalendarDays size={19} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{event.title}</p>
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
                  {event.duration_minutes} {t('мин')} · {timeZone}
                </p>
              </div>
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
    </div>
  );
}
