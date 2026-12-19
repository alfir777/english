import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Session } from '@/entities/session';
import { initialTimeZone } from '@/features/schedule';
import { api, mutate } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import { field } from '@/shared/ui/styles';
import {
  DatePicker,
  Loading,
  Message,
  primaryButton,
  quietButton,
  Switch,
  TimeZoneSelect,
  TimePicker,
  isValidTime,
  Toast,
  WorkspaceHeading,
} from '@/shared/ui';

type Interval = { weekday: number; start: string; end: string };
type Exception = {
  local_date: string;
  starts_at: string | null;
  ends_at: string | null;
  available: boolean;
};
type Settings = {
  configured?: boolean;
  enabled: boolean;
  time_zone: string;
  weekly_hours: Interval[];
  exceptions: Exception[];
  duration_minutes: number;
  buffer_minutes: number;
  min_notice_minutes: number;
  horizon_days: number;
  cancel_notice_minutes: number;
  reschedule_notice_minutes: number;
};
const initial: Settings = {
  enabled: false,
  time_zone: 'UTC',
  weekly_hours: [],
  exceptions: [],
  duration_minutes: 60,
  buffer_minutes: 0,
  min_notice_minutes: 1440,
  horizon_days: 60,
  cancel_notice_minutes: 1440,
  reschedule_notice_minutes: 1440,
};
const weekdays = [
  { id: 0, label: 'Понедельник' },
  { id: 1, label: 'Вторник' },
  { id: 2, label: 'Среда' },
  { id: 3, label: 'Четверг' },
  { id: 4, label: 'Пятница' },
  { id: 5, label: 'Суббота' },
  { id: 6, label: 'Воскресенье' },
];

function nextAvailableInterval(
  weekday: number,
  existing: Interval[],
): Interval {
  let start = 8 * 60;
  for (const item of [...existing].sort((a, b) =>
    a.start.localeCompare(b.start),
  )) {
    const itemStart =
      Number(item.start.slice(0, 2)) * 60 + Number(item.start.slice(3));
    const itemEnd =
      Number(item.end.slice(0, 2)) * 60 + Number(item.end.slice(3));
    if (start + 60 <= itemStart) break;
    if (start < itemEnd) start = itemEnd;
  }
  if (start + 60 > 23 * 60) start = 8 * 60;
  const format = (minutes: number) =>
    `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  return { weekday, start: format(start), end: format(start + 60) };
}

export function BookingSettingsPage({ session }: { session: Session }) {
  const t = useUi();
  const query = useQueryClient();
  const settings = useQuery({
    queryKey: ['booking-settings'],
    queryFn: () => api<Settings>('/teacher/schedule/booking-settings'),
  });
  const [form, setForm] = useState<Settings>(() => ({
    ...initial,
    time_zone: initialTimeZone(),
  }));
  const [closedDate, setClosedDate] = useState('');
  const [closedStart, setClosedStart] = useState('');
  const [closedEnd, setClosedEnd] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (settings.data)
      setForm({
        ...initial,
        ...settings.data,
        time_zone: settings.data.configured
          ? settings.data.time_zone
          : initialTimeZone(),
        exceptions: settings.data.exceptions || [],
      });
  }, [settings.data]);
  const update = (patch: Partial<Settings>) =>
    setForm((current) => ({ ...current, ...patch }));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      const result = await mutate<Settings>(
        '/teacher/schedule/booking-settings',
        session.csrf,
        form,
        'PUT',
      );
      query.setQueryData(['booking-settings'], result);
      setSaved(true);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (settings.isLoading) return <Loading />;
  if (settings.error)
    return <Message error={(settings.error as Error).message} />;
  return (
    <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6">
      <WorkspaceHeading
        eyebrow={t('Расписание')}
        title={t('Настройки бронирования')}
        description={t('Укажите, когда ученики могут записываться на занятия.')}
      />
      <Message error={error} />
      <form onSubmit={submit} className="mt-4 grid gap-3">
        <section className="rounded-xl border border-stone-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
            <div className="flex min-w-56 flex-1 items-center justify-between gap-4">
              <span>
                <strong className="block">{t('Самостоятельная запись')}</strong>
                <span className="text-sm text-stone-500 dark:text-slate-400">
                  {t('Ученики смогут выбрать свободное время')}
                </span>
              </span>
              <Switch
                checked={form.enabled}
                onCheckedChange={(enabled) => update({ enabled })}
                ariaLabel={t('Самостоятельная запись')}
              />
            </div>
            <div className="grid min-w-64 flex-1 gap-1.5 text-sm font-medium">
              <span>{t('Часовой пояс преподавателя')}</span>
              <TimeZoneSelect
                value={form.time_zone}
                onValueChange={(time_zone) => update({ time_zone })}
                ariaLabel={t('Часовой пояс преподавателя')}
              />
              <span className="text-xs font-normal text-stone-500 dark:text-slate-400">
                {t('Рабочие часы указаны в выбранном часовом поясе.')}
              </span>
            </div>
          </div>
        </section>
        <section className="rounded-xl border border-stone-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">{t('Рабочие часы')}</h2>
            <span className="text-xs text-stone-500 dark:text-slate-400">
              {t('Укажите время по выбранному часовому поясу.')}
            </span>
          </div>
          <div className="mt-2 divide-y divide-stone-100 dark:divide-slate-800">
            {weekdays.map((day) => {
              const weekday = day.id;
              const intervals = form.weekly_hours
                .map((item, index) => ({ item, index }))
                .filter(({ item }) => item.weekday === weekday)
                .sort((a, b) => a.item.start.localeCompare(b.item.start));
              const working = intervals.length > 0;
              const setDayIntervals = (next: Interval[]) =>
                update({
                  weekly_hours: [
                    ...form.weekly_hours.filter(
                      (item) => item.weekday !== weekday,
                    ),
                    ...next,
                  ],
                });
              return (
                <div
                  key={day.id}
                  className="grid gap-2 py-2.5 sm:grid-cols-[190px_minmax(0,1fr)] sm:items-start"
                >
                  <div className="flex min-h-9 items-center gap-3">
                    <Switch
                      checked={working}
                      onCheckedChange={(enabled) =>
                        setDayIntervals(
                          enabled
                            ? [{ weekday, start: '09:00', end: '17:00' }]
                            : [],
                        )
                      }
                      ariaLabel={`${t(day.label)} · ${t('Рабочий день')}`}
                    />
                    <span className="text-sm font-medium">{t(day.label)}</span>
                  </div>
                  <div className="min-w-0">
                    {working ? (
                      <>
                        <div className="grid gap-1.5">
                          {intervals.map(({ item }, index) => (
                            <div
                              key={`${weekday}-${item.start}-${item.end}`}
                              className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2"
                            >
                              <TimePicker
                                className="min-w-0"
                                step={15}
                                value={item.start}
                                ariaLabel={`${t(day.label)} · ${t('Начало')}`}
                                onValueChange={(start) =>
                                  setDayIntervals(
                                    intervals.map(({ item: interval }, i) =>
                                      i === index
                                        ? { ...interval, start }
                                        : interval,
                                    ),
                                  )
                                }
                              />
                              <span
                                aria-hidden="true"
                                className="text-stone-400"
                              >
                                —
                              </span>
                              <TimePicker
                                className="min-w-0"
                                step={15}
                                value={item.end}
                                ariaLabel={`${t(day.label)} · ${t('Окончание')}`}
                                onValueChange={(end) =>
                                  setDayIntervals(
                                    intervals.map(({ item: interval }, i) =>
                                      i === index
                                        ? { ...interval, end }
                                        : interval,
                                    ),
                                  )
                                }
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setDayIntervals(
                                    intervals
                                      .filter((_, i) => i !== index)
                                      .map(({ item: interval }) => interval),
                                  )
                                }
                                className="grid size-8 place-items-center rounded-lg text-stone-500 transition hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:text-slate-400 dark:hover:bg-rose-950/30 dark:hover:text-rose-300"
                                aria-label={`${t('Удалить интервал')} · ${t(day.label)}`}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          ))}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                          <button
                            type="button"
                            className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                            onClick={() => {
                              const next = nextAvailableInterval(
                                weekday,
                                intervals.map(({ item }) => item),
                              );
                              setDayIntervals([
                                ...intervals.map(({ item }) => item),
                                next,
                              ]);
                            }}
                          >
                            <Plus size={14} />
                            {t('Добавить интервал')}
                          </button>
                          <button
                            type="button"
                            className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-xs text-stone-500 hover:bg-stone-100 dark:text-slate-400 dark:hover:bg-slate-800"
                            onClick={() => {
                              const copied = intervals.map(({ item }) => item);
                              const workingDays = new Set(
                                form.weekly_hours.map((item) => item.weekday),
                              );
                              update({
                                weekly_hours: [
                                  ...form.weekly_hours.filter(
                                    (item) => item.weekday === weekday,
                                  ),
                                  ...weekdays
                                    .filter(
                                      (target) =>
                                        target.id !== weekday &&
                                        workingDays.has(target.id),
                                    )
                                    .flatMap((target) =>
                                      copied.map((item) => ({
                                        ...item,
                                        weekday: target.id,
                                      })),
                                    ),
                                ],
                              });
                            }}
                          >
                            <Copy size={13} />
                            {t('Копировать на рабочие дни')}
                          </button>
                        </div>
                      </>
                    ) : (
                      <span className="flex h-9 items-center text-sm text-stone-500 dark:text-slate-400">
                        {t('Выходной')}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <h2 className="font-semibold">{t('Правила записи')}</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {(
              [
                ['duration_minutes', 'Длительность занятия', 15, 240, 15],
                ['buffer_minutes', 'Перерыв между занятиями', 0, 180, 5],
                [
                  'min_notice_minutes',
                  'Минимум времени до занятия, мин',
                  0,
                  10080,
                  30,
                ],
                ['horizon_days', 'Горизонт бронирования, дней', 1, 365, 1],
                [
                  'cancel_notice_minutes',
                  'Отмена не позднее, мин',
                  0,
                  10080,
                  30,
                ],
                [
                  'reschedule_notice_minutes',
                  'Перенос не позднее, мин',
                  0,
                  10080,
                  30,
                ],
              ] as const
            ).map(([key, label, min, max, step]) => (
              <label key={key} className="grid gap-1 text-sm">
                {t(label)}
                <input
                  className={field}
                  type="number"
                  min={min}
                  max={max}
                  step={step}
                  value={form[key]}
                  onChange={(e) => update({ [key]: Number(e.target.value) })}
                />
              </label>
            ))}
          </div>
        </section>
        <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <h2 className="font-semibold">{t('Выходные и ограничения')}</h2>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <DatePicker
              ariaLabel={t('Дата')}
              value={closedDate}
              onValueChange={setClosedDate}
            />
            <TimePicker
              ariaLabel={t('Начало ограничения')}
              step={15}
              value={closedStart}
              onValueChange={setClosedStart}
            />
            <TimePicker
              ariaLabel={t('Конец ограничения')}
              step={15}
              value={closedEnd}
              onValueChange={setClosedEnd}
            />
            <button
              className={quietButton}
              type="button"
              disabled={
                !closedDate ||
                !!closedStart !== !!closedEnd ||
                (!!closedStart && !isValidTime(closedStart)) ||
                (!!closedEnd && !isValidTime(closedEnd))
              }
              onClick={() => {
                if (closedDate) {
                  update({
                    exceptions: [
                      ...form.exceptions.filter(
                        (x) =>
                          x.local_date !== closedDate ||
                          x.starts_at !== (closedStart || null) ||
                          x.ends_at !== (closedEnd || null),
                      ),
                      {
                        local_date: closedDate,
                        starts_at: closedStart || null,
                        ends_at: closedEnd || null,
                        available: false,
                      },
                    ],
                  });
                  setClosedDate('');
                  setClosedStart('');
                  setClosedEnd('');
                }
              }}
            >
              {t('Добавить ограничение')}
            </button>
          </div>
          <p className="mt-2 text-xs text-stone-500">
            {t('Оставьте время пустым, чтобы закрыть весь день.')}
          </p>
          <ul className="mt-3 grid gap-2">
            {form.exceptions.map((exception) => (
              <li
                key={`${exception.local_date}-${exception.starts_at || 'all-day'}`}
                className="flex items-center justify-between rounded-lg bg-stone-50 px-3 py-2 text-sm dark:bg-slate-800"
              >
                <span>
                  {exception.local_date}
                  {exception.starts_at
                    ? ` · ${exception.starts_at}–${exception.ends_at}`
                    : ` · ${t('Выходной')}`}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    update({
                      exceptions: form.exceptions.filter(
                        (x) => x !== exception,
                      ),
                    })
                  }
                  aria-label={t('Удалить ограничение')}
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        </section>
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? t('Сохраняем…') : t('Сохранить настройки')}
        </button>
      </form>
      <Toast
        message={saved ? t('Настройки сохранены') : ''}
        onDismiss={() => setSaved(false)}
      />
    </div>
  );
}
