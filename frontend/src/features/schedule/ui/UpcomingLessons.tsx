import { useQuery } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ScheduleList } from '@/entities/schedule';
import { api } from '@/shared/api';
import { useLanguage, useUi } from '@/shared/i18n';
import { dateTimeLabel, initialTimeZone } from '../model/dates';

export function UpcomingLessons({
  audience,
}: {
  audience: 'teacher' | 'learner';
}) {
  const t = useUi();
  const { language } = useLanguage();
  const timeZone = initialTimeZone();
  const schedule = useQuery({
    queryKey: [
      audience === 'teacher'
        ? 'teacher-schedule-upcoming'
        : 'learner-schedule-upcoming',
      3,
    ],
    queryFn: () =>
      api<ScheduleList>(
        audience === 'teacher'
          ? '/teacher/schedule/upcoming?limit=3'
          : '/schedule/upcoming?limit=3',
      ),
  });

  return (
    <section className="rounded-xl border border-stone-200 bg-white px-4 py-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <CalendarDays
            size={17}
            className="text-emerald-700 dark:text-emerald-400"
          />
          {t('Ближайшие занятия')}
        </h2>
        <Link
          to="/schedule"
          className="text-sm font-medium text-emerald-800 hover:underline dark:text-emerald-300"
        >
          {t('Расписание')}
        </Link>
      </div>
      {schedule.isLoading ? (
        <p className="mt-3 text-sm text-stone-500 dark:text-slate-400">
          {t('Загружаем…')}
        </p>
      ) : schedule.error ? (
        <p
          role="alert"
          className="mt-3 text-sm text-rose-700 dark:text-rose-300"
        >
          {schedule.error.message}
        </p>
      ) : schedule.data?.events.length ? (
        <div className="mt-2 grid gap-1 sm:grid-cols-3">
          {schedule.data.events.map((event) => (
            <Link
              key={event.id}
              to="/schedule"
              className="min-w-0 rounded-lg px-2 py-2 hover:bg-stone-50 dark:hover:bg-slate-800"
            >
              <span className="block truncate text-sm font-medium">
                {audience === 'teacher' ? event.student_name : event.title}
              </span>
              <span className="block text-xs text-stone-500 dark:text-slate-400">
                {dateTimeLabel(event.starts_at, timeZone, language)}
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-sm text-stone-500 dark:text-slate-400">
          {t('Ближайших занятий пока нет.')}
        </p>
      )}
    </section>
  );
}
