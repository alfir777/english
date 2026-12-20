import type { ReactNode } from 'react';
import { tableWrap } from './workspace';

export function DataTable({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`${tableWrap} ${className}`}><table className="w-full min-w-[720px] table-fixed border-collapse text-left text-sm">{children}</table></div>;
}
