import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock3,
  GraduationCap,
  Globe2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Session } from '@/entities/session';
import {
  bookingMonthCells,
  initialTimeZone,
  timeZoneLabel,
} from '@/features/schedule';
import { api, mutate } from '@/shared/api';
import { useLanguage, useUi } from '@/shared/i18n';
import { Select } from '@/shared/ui/Select';
import {
  EmptyState,
  ErrorView,
  Loading,
  Message,
  primaryButton,
  WorkspaceHeading,
} from '@/shared/ui';

type Teacher = {
  teacher_id: number;
  teacher_name: string;
  child_id?: number;
  child_name?: string;
};
type Teachers = {
  teachers: Teacher[];
  children?: { id: number; name: string }[];
};
type Slot = {
  starts_at: string;
  ends_at: string;
  local_start: string;
  local_date: string;
};
type Availability = {
  slots: Slot[];
  duration_minutes: number;
  teacher_name: string;
  time_zone: string;
};
const key = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export function LessonBookingPage({ session }: { session: Session }) {
  const t = useUi();
  const { language } = useLanguage();
  const query = useQueryClient();
  const [searchParams] = useSearchParams();
  const rescheduleId = Number(searchParams.get('reschedule')) || undefined;
  const parent = session.user?.role === 'parent';
  const [childId, setChildId] = useState(searchParams.get('child_id') || '');
  const [teacherId, setTeacherId] = useState(
    searchParams.get('teacher_id') || '',
  );
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [selectedDate, setSelectedDate] = useState(key(new Date()));
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [tz] = useState(initialTimeZone);
  const [booked, setBooked] = useState(false);
  const [error, setError] = useState('');
  const childParam = parent && childId ? `?child_id=${childId}` : '';
  const ownedSchedule = useQuery({
    queryKey: ['learner-schedule-upcoming'],
    queryFn: () =>
      api<{ events: { id: number; teacher_id?: number }[] }>(
        '/schedule/upcoming?limit=20',
      ),
    enabled: !!rescheduleId && !parent,
  });
  const teacherData = useQuery({
    queryKey: ['booking-teachers', childId],
    queryFn: () => api<Teachers>(`/schedule/booking/teachers${childParam}`),
  });
  const teachers = teacherData.data?.teachers || [];
  useEffect(() => {
    const event = ownedSchedule.data?.events.find(
      (item) => item.id === rescheduleId,
    );
    if (event?.teacher_id) setTeacherId(String(event.teacher_id));
  }, [ownedSchedule.data, rescheduleId]);
  useEffect(() => {
    if (teachers.length === 1) setTeacherId(String(teachers[0].teacher_id));
  }, [teachers]);
  const first = key(month);
  const last = key(new Date(month.getFullYear(), month.getMonth() + 1, 0));
  const availability = useQuery({
    queryKey: ['booking-availability', teacherId, childId, first, tz],
    queryFn: () =>
      api<Availability>(
        `/schedule/booking/availability?teacher_id=${teacherId}&date_from=${first}&date_to=${last}&time_zone=${encodeURIComponent(tz)}${parent ? `&child_id=${childId}` : ''}`,
      ),
    enabled: !!teacherId && (!parent || !!childId),
  });
  const slotsByDate = useMemo(() => {
    const result: Record<string, Slot[]> = {};
    for (const slot of availability.data?.slots || []) {
      if (!result[slot.local_date]) result[slot.local_date] = [];
      result[slot.local_date].push(slot);
    }
    return result;
  }, [availability.data]);
  const calendarCells = bookingMonthCells(first);
  const navigateMonth = (offset: number) => {
    const next = new Date(month.getFullYear(), month.getMonth() + offset, 1);
    setMonth(next);
    setSelectedDate(key(next));
    setSelectedSlot(null);
  };
  const weekdays =
    language === 'ru'
      ? ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
      : ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  const mutation = useMutation({
    mutationFn: () =>
      mutate(
        rescheduleId
          ? `/schedule/booking/events/${rescheduleId}/reschedule`
          : '/schedule/booking',
        session.csrf,
        {
          teacher_id: Number(teacherId),
          starts_at: selectedSlot?.starts_at,
          time_zone: tz,
          child_id: parent ? Number(childId) : undefined,
        },
      ),
    onSuccess: async () => {
      setBooked(true);
      setError('');
      setSelectedSlot(null);
      await query.invalidateQueries({
        queryKey: ['learner-schedule-upcoming'],
      });
    },
    onError: (cause) => {
      setError((cause as Error).message);
      setSelectedSlot(null);
      void query.invalidateQueries({ queryKey: ['booking-availability'] });
    },
  });
  const monthLabel = new Intl.DateTimeFormat(
    language === 'ru' ? 'ru-RU' : 'en-US',
    { month: 'long', year: 'numeric' },
  ).format(month);
  const timeLabel = (slot: Slot) =>
    new Intl.DateTimeFormat(language === 'ru' ? 'ru-RU' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: tz,
    }).format(new Date(slot.starts_at));
  if (parent && !childId && teacherData.isLoading) return <Loading />;
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <WorkspaceHeading
        eyebrow={t('Расписание')}
        title={
          rescheduleId ? t('Перенести занятие') : t('Записаться на занятие')
        }
        description={t('Выберите преподавателя, день и свободное время.')}
      />
      <Message error={error} />
      {booked && (
        <section
          className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/40"
          role="status"
        >
          <CircleCheck
            className="shrink-0 text-emerald-700 dark:text-emerald-300"
            size={22}
          />
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold">
              {rescheduleId
                ? t('Занятие перенесено')
                : t('Запись подтверждена')}
            </h2>
            <p className="text-sm text-stone-600 dark:text-slate-300">
              {t('Новое занятие появится в расписании.')}
            </p>
          </div>
          <Link
            to="/schedule"
            className="text-sm font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
          >
            {t('Открыть расписание')}
          </Link>
        </section>
      )}
      {parent && (
        <div className="mb-4 grid max-w-sm gap-2 text-sm font-medium">
          <span>{t('Ученик')}</span>
          <Select
            ariaLabel={t('Выберите ребёнка')}
            value={childId}
            onValueChange={(value) => {
              setChildId(value);
              setTeacherId('');
              setBooked(false);
            }}
            options={(teacherData.data?.children || []).map((child) => ({
              value: String(child.id),
              label: child.name,
            }))}
          />
          {!teacherData.data?.children?.length && !teacherData.isLoading && (
            <span className="font-normal text-stone-500">
              {t('Добавьте профиль ребёнка, чтобы записать его на занятие.')}
            </span>
          )}
        </div>
      )}
      {(!parent || childId) && (
        <div className="mb-4 grid max-w-sm gap-2 text-sm font-medium">
          <span>{t('Преподаватель')}</span>
          <Select
            ariaLabel={t('Выберите преподавателя')}
            value={teacherId}
            onValueChange={(value) => {
              setTeacherId(value);
              setBooked(false);
            }}
            options={teachers.map((teacher) => ({
              value: String(teacher.teacher_id),
              label: teacher.teacher_name,
            }))}
          />
          {teacherData.error && (
            <span className="font-normal text-rose-700">
              {(teacherData.error as Error).message}
            </span>
          )}
        </div>
      )}
      {teacherId && availability.isLoading ? (
        <Loading />
      ) : teacherId && availability.error ? (
        <ErrorView message={(availability.error as Error).message} />
      ) : (
        teacherId &&
        availability.data && (
          <section className="grid gap-4 rounded-2xl border border-stone-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-[minmax(0,1.1fr)_minmax(300px,.9fr)] sm:p-5">
            <div>
              <div className="flex items-center gap-3 border-b border-stone-100 pb-4 dark:border-slate-800">
                <span className="grid size-10 place-items-center rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                  <GraduationCap size={21} />
                </span>
                <div>
                  <strong>{t('Английский язык')}</strong>
                  <p className="text-sm text-stone-500">
                    {availability.data.duration_minutes} {t('минут')}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between">
                <button
                  type="button"
                  aria-label={t('Предыдущий месяц')}
                  onClick={() => navigateMonth(-1)}
                  className="rounded-lg p-2 hover:bg-stone-100 dark:hover:bg-slate-800"
                >
                  <ChevronLeft size={18} />
                </button>
                <h2 className="font-semibold capitalize">{monthLabel}</h2>
                <button
                  type="button"
                  aria-label={t('Следующий месяц')}
                  onClick={() => navigateMonth(1)}
                  className="rounded-lg p-2 hover:bg-stone-100 dark:hover:bg-slate-800"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
              <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs text-stone-500">
                {weekdays.map((day) => (
                  <span key={day} className="py-2">
                    {day}
                  </span>
                ))}
                {calendarCells.map((cell) => {
                  const day = cell.day;
                  const date = cell.date || '';
                  const active = !!slotsByDate[date]?.length;
                  return (
                    <button
                      key={cell.key}
                      type="button"
                      disabled={!active}
                      aria-pressed={date === selectedDate}
                      aria-hidden={cell.date === null}
                      aria-label={
                        date
                          ? `${new Intl.DateTimeFormat(language === 'ru' ? 'ru-RU' : 'en-US', { dateStyle: 'full' }).format(new Date(`${date}T12:00:00`))} · ${active ? t('Есть свободное время') : t('Нет свободного времени')}`
                          : undefined
                      }
                      onClick={() => {
                        setSelectedDate(date);
                        setSelectedSlot(null);
                        setBooked(false);
                      }}
                      className={`relative aspect-square rounded-xl text-sm transition ${date === selectedDate ? 'bg-emerald-700 font-semibold text-white' : active ? 'bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-200' : 'text-stone-300 dark:text-slate-700'}`}
                    >
                      {day}
                      {active && date !== selectedDate && (
                        <span className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-emerald-600" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="border-t border-stone-100 pt-4 dark:border-slate-800 md:border-l md:border-t-0 md:pl-5 md:pt-0">
              <h2 className="font-semibold">
                {new Intl.DateTimeFormat(
                  language === 'ru' ? 'ru-RU' : 'en-US',
                  { weekday: 'long', day: 'numeric', month: 'long' },
                ).format(new Date(`${selectedDate}T12:00:00`))}{' '}
                · {t('свободное время')}
              </h2>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-stone-500">
                <Globe2 size={14} />
                {timeZoneLabel(tz, language)}
              </p>
              {availability.isFetching ? (
                <div className="py-6">
                  <Loading />
                </div>
              ) : slotsByDate[selectedDate]?.length ? (
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {slotsByDate[selectedDate].map((slot) => (
                    <button
                      key={slot.starts_at}
                      type="button"
                      aria-pressed={selectedSlot?.starts_at === slot.starts_at}
                      onClick={() => {
                        setSelectedSlot(slot);
                        setBooked(false);
                      }}
                      className={`rounded-xl border px-3 py-3 text-sm font-medium transition ${selectedSlot?.starts_at === slot.starts_at ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-stone-200 text-emerald-800 hover:border-emerald-600 hover:bg-emerald-50 dark:border-slate-700 dark:text-emerald-300 dark:hover:bg-emerald-950'}`}
                    >
                      {timeLabel(slot)}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-sm text-stone-500">
                  {t('На этот день свободного времени нет.')}
                </div>
              )}
              <button
                type="button"
                disabled={!selectedSlot || mutation.isPending}
                onClick={() => mutation.mutate()}
                className={`${primaryButton} mt-4 w-full justify-center`}
              >
                <Clock3 size={16} />
                {mutation.isPending
                  ? t('Подтверждаем…')
                  : rescheduleId
                    ? t('Подтвердить перенос')
                    : t('Подтвердить запись')}
              </button>
            </div>
          </section>
        )
      )}
      {teacherId &&
        availability.data &&
        availability.data.slots.length === 0 &&
        !availability.isFetching && (
          <div className="mt-4">
            <EmptyState
              title={t('Свободного времени пока нет')}
              text={t(
                'Попробуйте выбрать другой месяц или уточните расписание у преподавателя.',
              )}
            />
          </div>
        )}
      {!teacherId &&
        (!parent || childId) &&
        !teacherData.isLoading &&
        teachers.length === 0 && (
          <EmptyState
            title={t('Нет доступных преподавателей')}
            text={t(
              'Для записи нужна активная связь с преподавателем, у которого включено бронирование.',
            )}
          />
        )}
    </div>
  );
}
