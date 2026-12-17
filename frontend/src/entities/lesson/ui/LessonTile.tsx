import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Lesson } from '../model/types';

type LessonProgress = { passed: number; total: number };

export function LessonTile({
  lesson,
  progress,
}: {
  lesson: Lesson;
  progress?: LessonProgress;
}) {
  const complete = !!progress?.total && progress.passed >= progress.total;
  return (
    <Link
      to={`/lessons/${lesson.id}`}
      className="group flex min-w-0 items-center gap-4 border-b border-stone-100 px-4 py-3 transition hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-emerald-600 last:border-b-0 dark:border-slate-800 dark:hover:bg-slate-800/50"
    >
      <span
        className={`grid size-10 shrink-0 place-items-center rounded-lg text-xs font-semibold ${complete ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-stone-100 text-stone-600 dark:bg-slate-800 dark:text-slate-300'}`}
      >
        {String(lesson.position).padStart(2, '0')}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className="block truncate text-sm font-semibold text-stone-900 dark:text-white"
          title={lesson.title}
        >
          {lesson.title}
        </span>
        <span className="mt-0.5 block truncate text-xs text-stone-500 dark:text-slate-400">
          {lesson.objective}
        </span>
      </span>
      {progress?.total ? (
        <span className="hidden text-xs font-medium text-stone-500 dark:text-slate-400 sm:inline">
          {progress.passed}/{progress.total}
        </span>
      ) : null}
      <ArrowUpRight
        aria-hidden="true"
        size={17}
        className="shrink-0 text-stone-400 transition group-hover:text-emerald-700 dark:group-hover:text-emerald-400"
      />
    </Link>
  );
}
