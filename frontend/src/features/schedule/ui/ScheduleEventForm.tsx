import { useState, type FormEvent } from 'react';
import type { ScheduleEvent } from '@/entities/schedule';
import type { StudentProfile } from '@/entities/student-profile';
import { useLanguage, useUi } from '@/shared/i18n';
import {
  DatePicker,
  DateTimePicker,
  field,
  Label,
  Message,
  primaryButton,
  Select,
} from '@/shared/ui';
import { localDateTime } from '../model/dates';

export type ScheduleValues = {
  profile_id: number | null;
  title: string;
  notes: string;
  local_start: string;
  duration_minutes: number;
  time_zone: string;
  recurrence?: {
    frequency: string;
    interval: number;
    weekdays: string[];
    end_type: string;
    end_date?: string;
    count?: number;
  } | null;
};

const weekdayOptions = [
  ['MO', 'Пн', 'Mon'],
  ['TU', 'Вт', 'Tue'],
  ['WE', 'Ср', 'Wed'],
  ['TH', 'Чт', 'Thu'],
  ['FR', 'Пт', 'Fri'],
  ['SA', 'Сб', 'Sat'],
  ['SU', 'Вс', 'Sun'],
];

export function ScheduleEventForm({
  kind,
  event,
  day,
  initialStart,
  initialDuration,
  timeZone,
  students,
  selectedStudentId,
  busy,
  error,
  onSubmit,
}: {
  kind: 'lesson' | 'blocked';
  event?: ScheduleEvent;
  day: string;
  initialStart?: string;
  initialDuration?: number;
  timeZone: string;
  students: StudentProfile[];
  selectedStudentId?: number;
  busy: boolean;
  error?: string;
  onSubmit: (values: ScheduleValues) => void;
}) {
  const t = useUi();
  const { language } = useLanguage();
  const activeStudents = students.filter((student) => !student.archived);
  const canCreateLesson =
    kind !== 'lesson' || !!activeStudents.length || !!event;
  const [repeat, setRepeat] = useState('none');
  const [weekdays, setWeekdays] = useState<string[]>([]);
  const [endType, setEndType] = useState('never');
  const [startValue, setStartValue] = useState(
    event
      ? localDateTime(event.starts_at, timeZone)
      : initialStart || `${day}T10:00`,
  );
  const [endDate, setEndDate] = useState('');

  function submit(eventForm: FormEvent<HTMLFormElement>) {
    eventForm.preventDefault();
    const values = new FormData(eventForm.currentTarget);
    onSubmit({
      profile_id:
        kind === 'lesson' && !event
          ? Number(values.get('profile_id')) || null
          : (event?.profile_id ?? null),
      title: String(values.get('title') || ''),
      notes: String(values.get('notes') || ''),
      local_start: String(values.get('local_start') || ''),
      duration_minutes: Number(values.get('duration_minutes')),
      time_zone: String(values.get('time_zone') || ''),
      recurrence:
        repeat === 'none'
          ? null
          : {
              frequency:
                repeat === 'daily'
                  ? 'DAILY'
                  : repeat === 'weekly' || repeat === 'biweekly'
                    ? 'WEEKLY'
                    : 'MONTHLY',
              interval: repeat === 'biweekly' ? 2 : 1,
              weekdays:
                repeat === 'weekly' || repeat === 'biweekly' ? weekdays : [],
              end_type: endType,
              end_date:
                endType === 'date'
                  ? String(values.get('recurrence_end_date') || '')
                  : undefined,
              count:
                endType === 'count'
                  ? Number(values.get('recurrence_count'))
                  : undefined,
            },
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-5" aria-busy={busy}>
      <Message error={error} />
      {kind === 'lesson' && !event && (
        <Label title={t('Ученик')}>
          <Select
            name="profile_id"
            ariaLabel={t('Ученик')}
            defaultValue={String(
              selectedStudentId || activeStudents[0]?.id || '',
            )}
            options={activeStudents.map((student) => ({
              value: String(student.id),
              label: `${student.name} · ${student.level}`,
              indicator: student.status === 'connected' ? 'green' : 'gray',
            }))}
          />
        </Label>
      )}
      {kind === 'lesson' && !canCreateLesson && (
        <Message error={t('Сначала добавьте ученика в свой кабинет.')} />
      )}
      {event?.student_name && (
        <p className="text-sm text-stone-600 dark:text-slate-300">
          {t('Ученик')}: <strong>{event.student_name}</strong>
        </p>
      )}
      <Label
        title={
          kind === 'blocked'
            ? t('Причина недоступности')
            : t('Название занятия')
        }
      >
        <input
          className={field}
          name="title"
          defaultValue={
            event?.title || (kind === 'lesson' ? t('Занятие') : t('Недоступно'))
          }
          maxLength={120}
          required
        />
      </Label>
      <div className="grid gap-2">
        <span className="text-sm font-medium text-stone-700 dark:text-slate-200">
          {t('Дата и время начала')}
        </span>
        <DateTimePicker
          name="local_start"
          value={startValue}
          onValueChange={setStartValue}
          ariaLabel={t('Дата и время начала')}
          step={15}
          required
        />
      </div>
      <div>
        <Label title={t('Длительность, мин')}>
          <input
            className={field}
            name="duration_minutes"
            type="number"
            min={15}
            max={480}
            defaultValue={event?.duration_minutes || initialDuration || 60}
            required
          />
        </Label>
      </div>
      <input type="hidden" name="time_zone" value={timeZone} />
      {kind === 'lesson' && !event && (
        <section className="grid gap-3 rounded-xl border border-stone-200 p-3 dark:border-slate-700">
          <Label title={t('Повторение')}>
            <Select
              ariaLabel={t('Повторение')}
              value={repeat}
              onValueChange={setRepeat}
              options={[
                { value: 'none', label: t('Не повторять') },
                { value: 'daily', label: t('Каждый день') },
                { value: 'weekly', label: t('Каждую неделю') },
                { value: 'biweekly', label: t('Каждые две недели') },
                { value: 'monthly', label: t('Каждый месяц') },
              ]}
            />
          </Label>
          {(repeat === 'weekly' || repeat === 'biweekly') && (
            <div>
              <span className="mb-1 block text-sm font-medium">
                {t('Дни недели')}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {weekdayOptions.map(([code, ru, en]) => {
                  const active = weekdays.includes(code);
                  return (
                    <button
                      key={code}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setWeekdays(
                          active
                            ? weekdays.filter((day) => day !== code)
                            : [...weekdays, code],
                        )
                      }
                      className={`rounded-md border px-2.5 py-1.5 text-xs font-medium ${active ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-stone-200 hover:bg-stone-50 dark:border-slate-700 dark:hover:bg-slate-800'}`}
                    >
                      {language === 'ru' ? ru : en}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {repeat !== 'none' && (
            <>
              <Label title={t('Окончание повторения')}>
                <Select
                  ariaLabel={t('Окончание повторения')}
                  value={endType}
                  onValueChange={setEndType}
                  options={[
                    { value: 'never', label: t('Без даты окончания') },
                    { value: 'date', label: t('До определённой даты') },
                    {
                      value: 'count',
                      label: t('После указанного количества занятий'),
                    },
                  ]}
                />
              </Label>
              {endType === 'date' && (
                <div className="grid gap-2">
                  <span className="text-sm font-medium text-stone-700 dark:text-slate-200">
                    {t('Дата окончания')}
                  </span>
                  <DatePicker
                    name="recurrence_end_date"
                    value={endDate}
                    onValueChange={setEndDate}
                    ariaLabel={t('Дата окончания')}
                    min={day}
                    required
                  />
                </div>
              )}
              {endType === 'count' && (
                <Label title={t('Количество занятий')}>
                  <input
                    className={field}
                    name="recurrence_count"
                    type="number"
                    min={2}
                    max={500}
                    defaultValue={12}
                    required
                  />
                </Label>
              )}
              <p className="text-xs text-stone-500 dark:text-slate-400">
                {repeat === 'daily'
                  ? t('Каждый день')
                  : repeat === 'monthly'
                    ? t('Каждый месяц')
                    : weekdays.length
                      ? `${repeat === 'biweekly' ? t('Каждые две недели') : t('Каждую неделю')} ${weekdays
                          .map((code) => {
                            const day = weekdayOptions.find(
                              ([value]) => value === code,
                            );
                            return day
                              ? language === 'ru'
                                ? day[1]
                                : day[2]
                              : code;
                          })
                          .join(', ')}`
                      : t('Выберите дни недели')}{' '}
                · {startValue.slice(11, 16)}
              </p>
            </>
          )}
        </section>
      )}
      <Label title={t('Заметка для себя')}>
        <textarea
          className={field}
          name="notes"
          defaultValue={event?.notes || ''}
          rows={3}
          maxLength={2000}
        />
      </Label>
      <button
        type="submit"
        className={primaryButton}
        disabled={busy || !canCreateLesson}
      >
        {busy
          ? t('Подождите…')
          : event
            ? t('Сохранить изменения')
            : t('Добавить в расписание')}
      </button>
    </form>
  );
}
