import { useQuery } from '@tanstack/react-query';
import { BookOpen, GraduationCap } from 'lucide-react';
import type { Session } from '@/entities/session';
import { api } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import { EmptyState, ErrorView, Loading, Pill, WorkspaceHeading, panel } from '@/shared/ui';

type Preview = {
  id: number;
  name: string;
  level: string;
  notes: string;
  timeline: { id: number; text: string; created_at: string }[];
  lessons: unknown[];
  assignments: unknown[];
};

export function StudentPreviewPage({ session }: { session: Session }) {
  const t = useUi();
  const profileId = session.access_mode?.profile_id;
  const preview = useQuery({
    queryKey: ['student-preview-card', profileId],
    queryFn: () => api<Preview>(`/teacher/students/${profileId}/preview`),
    enabled: !!profileId,
  });

  if (!profileId) return <ErrorView message={t('Предпросмотр недоступен')} />;
  if (preview.isLoading) return <Loading />;
  if (preview.error || !preview.data) {
    return <ErrorView message={(preview.error as Error)?.message} />;
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-7 sm:px-6 lg:px-8">
      <WorkspaceHeading
        eyebrow={t('Предпросмотр ученика')}
        title={preview.data.name}
        description={t('Показаны только данные карточки ученика. Учётная запись не создана.')}
        action={<Pill>{preview.data.level}</Pill>}
      />
      {preview.data.notes ? (
        <section className={`${panel} p-5`}>
          <h2 className="font-semibold">{t('Контекст для занятий')}</h2>
          <p className="mt-2 whitespace-pre-line text-sm text-stone-600 dark:text-slate-300">
            {preview.data.notes}
          </p>
        </section>
      ) : !preview.data.timeline.length ? (
        <EmptyState
          title={t('Дополнительных данных пока нет')}
          text={t('В карточке ученика нет заметок или истории.')}
        />
      ) : null}
      <section className="mt-6">
        <h2 className="mb-3 flex items-center gap-2 font-semibold">
          <GraduationCap size={18} /> {t('Доступные данные')}
        </h2>
        <div className={`${panel} divide-y divide-stone-100 dark:divide-slate-800`}>
          <div className="flex items-center gap-3 p-4 text-sm">
            <BookOpen size={17} className="text-emerald-700 dark:text-emerald-300" />
            <span>{t('Учебных материалов')}</span>
            <span className="ml-auto font-medium">{preview.data.lessons.length}</span>
          </div>
          <div className="flex items-center gap-3 p-4 text-sm">
            <span>{t('Домашних заданий')}</span>
            <span className="ml-auto font-medium">{preview.data.assignments.length}</span>
          </div>
        </div>
      </section>
      {!!preview.data.timeline.length && (
        <section className="mt-6">
          <h2 className="mb-3 font-semibold">{t('Заметки и история')}</h2>
          <div className={`${panel} divide-y divide-stone-100 dark:divide-slate-800`}>
            {preview.data.timeline.map((entry) => (
              <p key={entry.id} className="whitespace-pre-line p-4 text-sm">
                {entry.text}
              </p>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
