import type { FormEvent } from 'react';
import type { StudentProfile } from '@/entities/student-profile';
import { useUi } from '@/shared/i18n';
import { field, Label, primaryButton, Select } from '@/shared/ui';

export type ProvisionValues = {
  username: string;
  name: string;
  level: string;
  notes: string;
};

export function ProvisionStudentForm({
  student,
  busy,
  onSubmit,
}: {
  student?: StudentProfile;
  busy: boolean;
  onSubmit: (values: ProvisionValues) => void;
}) {
  const t = useUi();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSubmit({
      username: String(data.get('username') || ''),
      name: student?.name || String(data.get('name') || ''),
      level: student?.level || String(data.get('level') || 'A1'),
      notes: student?.notes || String(data.get('notes') || ''),
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      {!student && (
        <>
          <Label title={t('Имя или псевдоним')}>
            <input className={field} name="name" required maxLength={120} />
          </Label>
          <Label title={t('Уровень')}>
            <Select
              name="level"
              ariaLabel={t('Уровень')}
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
              rows={3}
              maxLength={4000}
            />
          </Label>
        </>
      )}
      <Label title={t('Логин ученика')}>
        <input
          className={field}
          name="username"
          required
          minLength={3}
          maxLength={30}
          pattern="[a-zA-Z0-9_.-]{3,30}"
          autoComplete="off"
          placeholder="student_name"
        />
      </Label>
      <p className="text-sm leading-6 text-stone-500 dark:text-slate-400">
        {t(
          'Временный пароль будет создан автоматически. Ученик сменит его при первом входе и подтвердит связь.',
        )}
      </p>
      <button type="submit" className={primaryButton} disabled={busy}>
        {busy ? t('Подождите…') : t('Выдать доступ')}
      </button>
    </form>
  );
}
