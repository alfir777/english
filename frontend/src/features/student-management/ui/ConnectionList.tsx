import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link2 } from 'lucide-react';
import type { Session } from '@/entities/session';
import type { Connection } from '@/entities/student-profile';
import { api } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import { ConfirmDialog, Message, panel, quietButton } from '@/shared/ui';
import { useStudentAction } from '../model/useStudentAction';

export function ConnectionList({ session }: { session: Session }) {
  const t = useUi();
  const { data } = useQuery({
    queryKey: ['connections'],
    queryFn: () => api<{ connections: Connection[] }>('/connections'),
  });
  const action = useStudentAction(session);
  const [selected, setSelected] = useState<Connection | null>(null);
  if (!data?.connections.length) return null;
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-base font-semibold">
        {t('Связанные преподаватели')}
      </h2>
      <Message error={action.problem} success={action.message} />
      <div className={panel}>
        {data.connections.map((connection) => (
          <div
            key={connection.profile_id}
            className="flex flex-wrap items-center gap-3 border-b border-stone-100 px-4 py-3 last:border-b-0 dark:border-slate-800"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
              <Link2 size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{connection.teacher_name}</p>
              {session.user?.role === 'parent' && (
                <p className="text-xs text-stone-500 dark:text-slate-400">
                  {connection.student_name}
                </p>
              )}
            </div>
            <button
              type="button"
              className={quietButton}
              onClick={() => setSelected(connection)}
            >
              {t('Отозвать связь')}
            </button>
          </div>
        ))}
      </div>
      {selected && (
        <ConfirmDialog
          title={t('Отозвать связь?')}
          description={t(
            'Преподаватель перестанет видеть прогресс и ответы этого аккаунта. Карточка и заметки сохранятся.',
          )}
          confirmLabel={t('Отозвать связь')}
          onClose={() => setSelected(null)}
          onConfirm={() => {
            void action.run(`/connections/${selected.profile_id}/revoke`);
            setSelected(null);
          }}
        />
      )}
    </section>
  );
}
