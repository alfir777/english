import type { FormEvent } from 'react';
import type { ScheduleEvent } from '@/entities/schedule';
import type { StudentProfile } from '@/entities/student-profile';
import { useUi } from '@/shared/i18n';
import { field, Label, Message, primaryButton, Select } from '@/shared/ui';
import { localDateTime } from '../model/dates';

export type ScheduleValues = {
  profile_id: number | null;
  title: string;
  notes: string;
  local_start: string;
  duration_minutes: number;
  time_zone: string;
};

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
  const activeStudents = students.filter((student) => !student.archived);
  const canCreateLesson =
    kind !== 'lesson' || !!activeStudents.length || !!event;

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
      <Label title={t('Дата и время начала')}>
        <input
          className={field}
          name="local_start"
          type="datetime-local"
          defaultValue={
            event
              ? localDateTime(event.starts_at, timeZone)
              : initialStart || `${day}T10:00`
          }
          required
        />
      </Label>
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
