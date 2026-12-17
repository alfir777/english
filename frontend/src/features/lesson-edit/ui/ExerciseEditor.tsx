import type { Exercise } from '@/entities/lesson';
import { useUi } from '@/shared/i18n';
import { card, field, Label, Pill, Select, secondary } from '@/shared/ui';

export function ExerciseEditor({
  exercise,
  save,
}: {
  exercise?: Exercise;
  save: (body: object) => void;
}) {
  const t = useUi();
  return (
    <form
      className={`${card} grid gap-4`}
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        save({
          kind: form.get('kind'),
          prompt: form.get('prompt'),
          options: String(form.get('options') || '')
            .split('\n')
            .filter(Boolean),
          answer: form.get('answer'),
          explanation: form.get('explanation'),
        });
        if (!exercise) event.currentTarget.reset();
      }}
    >
      <Pill tone="gray">
        {exercise
          ? t('Задание ${}', { value0: exercise.position })
          : t('Новое задание')}
      </Pill>
      <Label title={t('Тип')}>
        <Select
          name="kind"
          ariaLabel={t('Тип')}
          defaultValue={exercise?.kind || 'choice'}
          options={[
            { value: 'choice', label: t('Выбор ответа') },
            { value: 'text', label: t('Короткий ответ') },
          ]}
        />
      </Label>
      <Label title={t('Вопрос')}>
        <input
          className={field}
          name="prompt"
          defaultValue={exercise?.prompt}
          required
        />
      </Label>
      <Label title={t('Варианты для выбора, по одному в строке')}>
        <textarea
          className={field}
          name="options"
          defaultValue={exercise?.options.join('\n')}
          rows={3}
        />
      </Label>
      <Label title={t('Правильный ответ')}>
        <input
          className={field}
          name="answer"
          defaultValue={exercise?.answer || ''}
          required
        />
      </Label>
      <Label title={t('Объяснение')}>
        <textarea
          className={field}
          name="explanation"
          defaultValue={exercise?.explanation || ''}
          rows={2}
        />
      </Label>
      <button type="submit" className={secondary}>
        {exercise ? t('Сохранить упражнение') : t('Добавить упражнение')}
      </button>
    </form>
  );
}
