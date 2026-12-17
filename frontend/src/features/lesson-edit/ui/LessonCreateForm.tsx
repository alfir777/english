import { useUi } from '@/shared/i18n';
import { field, Label, primaryButton, Select } from '@/shared/ui';

export type NewLesson = {
  level: string;
  position: number;
  title: string;
  objective: string;
  theory: string;
  adult_examples: string;
  child_examples: string;
  homework: string;
  published: false;
};

export function LessonCreateForm({
  onCreate,
}: {
  onCreate: (lesson: NewLesson) => void;
}) {
  const t = useUi();
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        onCreate({
          level: String(fields.get('level')),
          position: Number(fields.get('position')),
          title: String(fields.get('title')),
          objective: String(fields.get('objective')),
          theory: String(fields.get('theory')),
          adult_examples: String(fields.get('adult_examples')),
          child_examples: String(fields.get('child_examples')),
          homework: String(fields.get('homework') || ''),
          published: false,
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Label title={t('Уровень')}>
          <Select
            name="level"
            ariaLabel={t('Уровень')}
            options={[
              { value: 'A1', label: 'A1' },
              { value: 'A2', label: 'A2' },
            ]}
          />
        </Label>
        <Label title={t('Номер урока')}>
          <input
            className={field}
            name="position"
            type="number"
            min="1"
            required
          />
        </Label>
      </div>
      <Label title={t('Название')}>
        <input className={field} name="title" required />
      </Label>
      <Label title={t('Цель')}>
        <textarea className={field} name="objective" rows={2} required />
      </Label>
      <Label title={t('Теория')}>
        <textarea className={field} name="theory" rows={4} required />
      </Label>
      <Label title={t('Примеры для взрослых')}>
        <textarea className={field} name="adult_examples" rows={2} required />
      </Label>
      <Label title={t('Примеры для детей')}>
        <textarea className={field} name="child_examples" rows={2} required />
      </Label>
      <Label title={t('Домашнее задание')}>
        <textarea className={field} name="homework" rows={2} />
      </Label>
      <button type="submit" className={primaryButton}>
        {t('Создать черновик')}
      </button>
    </form>
  );
}
