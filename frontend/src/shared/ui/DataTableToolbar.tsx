import type { ReactNode } from 'react';

export function DataTableToolbar({
  children,
  resultCount,
  resultLabel,
}: {
  children: ReactNode;
  resultCount?: number;
  resultLabel?: (count: number) => string;
}) {
  return (
    <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center">
      <div className="flex min-w-0 flex-col gap-2 md:flex-row md:items-center">
        {children}
      </div>
      {resultCount !== undefined && resultLabel && (
        <p className="text-sm text-stone-500 dark:text-slate-400 md:ml-auto md:whitespace-nowrap">
          {resultLabel(resultCount)}
        </p>
      )}
    </div>
  );
}
