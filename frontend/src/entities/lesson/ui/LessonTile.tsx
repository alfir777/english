import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useUi } from '@/shared/i18n';
import { card, Pill } from '@/shared/ui';
import type { Lesson } from '../model/types';

type LessonProgress = { passed: number; total: number };

export function LessonTile({
  lesson,
  progress,
}: {
  lesson: Lesson;
  progress?: LessonProgress;
}) {
  const t = useUi();

  return (
    <Link
      to={`/lessons/${lesson.id}`}
      className={`${card} group flex flex-col transition hover:-translate-y-1 hover:border-emerald-300 hover:shadow-lg`}
    >
      <div className="flex items-center justify-between">
        <Pill>
          {lesson.level} {t('· Урок')} {lesson.position}
        </Pill>
        <ChevronRight
          size={18}
          className="text-stone-400 dark:text-slate-500 group-hover:text-emerald-700 dark:group-hover:text-emerald-400"
        />
      </div>
      <h3 className="mt-6 text-xl font-bold text-emerald-950 dark:text-emerald-100">
        {lesson.title}
      </h3>
      <p className="mt-2 flex-1 text-sm leading-6 text-stone-600 dark:text-slate-300">
        {lesson.objective}
      </p>
      {progress && (
        <div className="mt-7 border-t border-stone-100 pt-4 text-xs font-semibold text-emerald-700 dark:border-slate-800 dark:text-emerald-400">
          {t('Упражнения:')} {progress.passed} / {progress.total}
        </div>
      )}
    </Link>
  );
}
