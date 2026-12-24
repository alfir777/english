import type { FormEvent } from 'react';
import type { StudentProfile } from '@/entities/student-profile';
import { useUi } from '@/shared/i18n';
import { field, Label, primaryButton, Select } from '@/shared/ui';

export function StudentForm({
  student,
  busy,
  onSubmit,
}: {
  student?: StudentProfile;
  busy: boolean;
  onSubmit: (values: { name: string; level: string; notes: string }) => void;
}) {
  const t = useUi();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSubmit({
      name: String(form.get('name') || ''),
      level: String(form.get('level') || 'A1'),
      notes: String(form.get('notes') || ''),
    });
  }
  return (
    <form onSubmit={submit} className="grid gap-5">
      <Label title={t('Имя или псевдоним')}>
        <input
          className={field}
          name="name"
          required
          maxLength={120}
          defaultValue={student?.name}
        />
      </Label>
      <Label title={t('Уровень')}>
        <Select
          name="level"
          ariaLabel={t('Уровень')}
          defaultValue={student?.level || 'A1'}
          options={['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((level) => ({
            value: level,
            label: level,
          }))}
        />
      </Label>
      <Label title={t('Заметки о занятиях')}>
        <textarea
          className={field}
          name="notes"
          rows={4}
          maxLength={4000}
          defaultValue={student?.notes}
          placeholder={t('Цели, интересы и полезный контекст для занятий')}
        />
      </Label>
      <button type="submit" className={primaryButton} disabled={busy}>
        {busy ? t('Подождите…') : t('Сохранить')}
      </button>
    </form>
  );
}
