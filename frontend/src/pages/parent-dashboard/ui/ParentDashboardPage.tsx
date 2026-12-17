import { useQuery } from '@tanstack/react-query';
import { GraduationCap, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Learner } from '@/entities/learner';
import type { Session } from '@/entities/session';
import { useParentProfiles } from '@/features/parent-profiles';
import { ConnectionList } from '@/features/student-management';
import { api } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import {
  Drawer,
  EmptyState,
  ErrorView,
  field,
  Label,
  Loading,
  Message,
  Pill,
  panel,
  primaryButton,
  quietButton,
  WorkspaceHeading,
} from '@/shared/ui';

export function ParentDashboardPage({ session }: { session: Session }) {
  const t = useUi();
  const [searchParams] = useSearchParams();
  const invite = searchParams.get('invite');
  const { data, error, isLoading } = useQuery({
    queryKey: ['parent'],
    queryFn: () => api<{ children: Learner[] }>('/parent'),
  });
  const { add, changePassword, problem, message } = useParentProfiles(session);
  const [drawer, setDrawer] = useState<
    { kind: 'create' } | { kind: 'password'; child: Learner } | null
  >(null);

  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorView message={(error as Error)?.message} />;
  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-8">
      <WorkspaceHeading
        eyebrow={t('Кабинет родителя')}
        title={t('Мои дети')}
        description={t('Следите за обучением и управляйте профилями детей.')}
        action={
          <button
            type="button"
            className={primaryButton}
            onClick={() => setDrawer({ kind: 'create' })}
          >
            <Plus size={16} />
            {t('Добавить ребёнка')}
          </button>
        }
      />
      <Message error={problem} success={message} />
      {invite && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/40">
          <p className="text-sm text-emerald-950 dark:text-emerald-100">
            {t(
              'После создания профиля ребёнка вернитесь к приглашению преподавателя.',
            )}
          </p>
          <Link
            to={`/invite/${encodeURIComponent(invite)}`}
            className={primaryButton}
          >
            {t('Вернуться к приглашению')}
          </Link>
        </div>
      )}
      {data.children.length ? (
        <div className={panel}>
          <div className="hidden grid-cols-[minmax(0,1fr)_100px_130px_150px] gap-3 border-b border-stone-100 bg-stone-50/70 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-stone-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400 sm:grid">
            <span>{t('Профиль')}</span>
            <span>{t('Уровень')}</span>
            <span>{t('Прогресс')}</span>
            <span>{t('Действия')}</span>
          </div>
          {data.children.map((child) => {
            const passed = Object.values(child.progress).reduce(
              (sum, item) => sum + item.passed,
              0,
            );
            return (
              <div
                key={child.id}
                className="flex flex-wrap items-center gap-3 border-b border-stone-100 px-5 py-4 last:border-b-0 dark:border-slate-800 sm:grid sm:grid-cols-[minmax(0,1fr)_100px_130px_150px]"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                    <GraduationCap size={19} />
                  </span>
                  <div className="min-w-0">
                    <p
                      className="truncate text-sm font-semibold"
                      title={child.name}
                    >
                      {child.name}
                    </p>
                    <p className="truncate text-xs text-stone-500 dark:text-slate-400">
                      {child.username}
                    </p>
                  </div>
                </div>
                <Pill>{child.level}</Pill>
                <span className="text-sm text-stone-600 dark:text-slate-300">
                  {passed} {t('верных ответов')}
                </span>
                <button
                  type="button"
                  className={quietButton}
                  onClick={() => setDrawer({ kind: 'password', child })}
                >
                  {t('Сменить пароль')}
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState
          title={t('Профилей пока нет.')}
          text={t('Создайте профиль ребёнка, чтобы следить за его обучением.')}
          action={
            <button
              type="button"
              className={primaryButton}
              onClick={() => setDrawer({ kind: 'create' })}
            >
              <Plus size={16} />
              {t('Добавить ребёнка')}
            </button>
          }
        />
      )}
      <ConnectionList session={session} />
      {drawer && (
        <Drawer
          title={
            drawer.kind === 'create'
              ? t('Добавить ребёнка')
              : `${t('Сменить пароль')}: ${drawer.child.name}`
          }
          onClose={() => setDrawer(null)}
        >
          <div className="mb-4">
            <Message error={problem} />
          </div>
          {drawer.kind === 'create' ? (
            <form
              className="grid gap-4"
              onSubmit={async (event) => {
                if (await add(event)) setDrawer(null);
              }}
            >
              <Label title={t('Имя')}>
                <input
                  className={field}
                  name="name"
                  required
                  maxLength={120}
                  placeholder={t('Как зовут ребёнка')}
                />
              </Label>
              <Label title={t('Логин латиницей')}>
                <input
                  className={field}
                  name="username"
                  required
                  minLength={3}
                  maxLength={30}
                  pattern="[a-zA-Z0-9_.-]{3,30}"
                  placeholder="student_name"
                />
              </Label>
              <Label title={t('Пароль, минимум 10 символов')}>
                <input
                  className={field}
                  name="password"
                  type="password"
                  required
                  minLength={10}
                  autoComplete="new-password"
                />
              </Label>
              <label className="flex gap-3 text-xs leading-5 text-stone-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  name="parent_confirmed"
                  value="yes"
                  required
                  className="mt-1"
                />
                {t(
                  'Я родитель или законный представитель, ребёнку не менее 7 лет, и я разрешаю создать его профиль.',
                )}
              </label>
              <button type="submit" className={primaryButton}>
                {t('Создать профиль')}
              </button>
            </form>
          ) : (
            <form
              className="grid gap-4"
              onSubmit={async (event) => {
                if (await changePassword(event, drawer.child)) setDrawer(null);
              }}
            >
              <Label title={t('Новый пароль ребёнка')}>
                <input
                  className={field}
                  name="password"
                  type="password"
                  minLength={10}
                  required
                  autoComplete="new-password"
                />
              </Label>
              <button type="submit" className={primaryButton}>
                {t('Сменить пароль')}
              </button>
            </form>
          )}
        </Drawer>
      )}
    </div>
  );
}
