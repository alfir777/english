import { useUi } from '@/shared/i18n';
import { useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { mutate } from '@/shared/api';
import { Pill, Message } from '@/shared/ui';
import { btn, card, field } from '@/shared/ui';
import type { Exercise } from '@/entities/lesson';

export function ExerciseCard({
  exercise,
  latest,
  csrf,
  refresh,
}: {
  exercise: Exercise;
  latest?: { response: string; correct: boolean };
  csrf: string;
  refresh: () => void;
}) {
  const t = useUi();
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState<{
    correct: boolean;
    explanation: string;
    message: string;
  } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await mutate<{
        correct: boolean;
        explanation: string;
        message: string;
      }>(`/exercises/${exercise.id}/attempts`, csrf, { response: answer });
      setResult(response);
      refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className={`${card} scroll-mt-24`} id={`exercise-${exercise.id}`}>
      <div className="mb-4 flex items-center justify-between">
        <Pill tone="gray">
          {t('Задание')} {exercise.position}
        </Pill>
        {latest?.correct && (
          <span className="flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 size={15} /> {t('Выполнено')}
          </span>
        )}
      </div>
      <h3 className="text-lg font-bold text-emerald-950 dark:text-emerald-100">
        {exercise.prompt}
      </h3>
      <form onSubmit={submit} className="mt-5 grid gap-3">
        {exercise.kind === 'choice' ? (
          exercise.options.map((option) => (
            <label
              key={option}
              className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition ${answer === option ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50' : 'border-stone-200 dark:border-slate-700 hover:border-emerald-300'}`}
            >
              <input
                type="radio"
                name="answer"
                value={option}
                checked={answer === option}
                onChange={() => setAnswer(option)}
                required
                className="accent-emerald-700"
              />
              {option}
            </label>
          ))
        ) : (
          <input
            className={field}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            maxLength={500}
            required
            placeholder={t('Введите короткий ответ')}
          />
        )}
        <button
          type="submit"
          className={`${btn} mt-2`}
          disabled={!answer || busy}
        >
          {t('Проверить')} <ArrowRight size={16} />
        </button>
      </form>
      <Message error={error} />
      {result ? (
        <div
          role="status"
          className={`mt-5 rounded-xl p-4 text-sm ${result.correct ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200' : 'bg-amber-50 text-amber-900'}`}
        >
          <strong>{result.message}</strong>
          <p className="mt-1">{result.explanation}</p>
        </div>
      ) : (
        latest && (
          <div
            className={`mt-5 rounded-xl p-4 text-sm ${latest.correct ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200' : 'bg-amber-50 text-amber-900'}`}
          >
            {latest.correct
              ? t('Последний ответ верный.')
              : t('Последний ответ неверный. Попробуйте ещё раз.')}
          </div>
        )
      )}
    </article>
  );
}
