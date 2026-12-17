import { useQuery } from '@tanstack/react-query';
import { Plus, Search, Settings2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { AdminAuditEvent, AdminLesson, AdminUser } from '@/entities/admin';
import type { Session } from '@/entities/session';
import { useAdminAction } from '@/features/admin-management';
import { LessonCreateForm } from '@/features/lesson-edit';
import { api } from '@/shared/api';
import { useLanguage, useUi } from '@/shared/i18n';
import {
  ActionMenu,
  ConfirmDialog,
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
  Select,
  table,
  tableWrap,
  td,
  th,
  WorkspaceHeading,
} from '@/shared/ui';

type Section =
  'overview' | 'users' | 'lessons' | 'audit' | 'reports' | 'settings';
type AdminOverview = {
  registrations: number;
  materials: number;
  published: number;
  signup_open: boolean;
};
type AdminReport = { id: number; user_name: string; message: string };
type DrawerState =
  | { kind: 'create-user' }
  | { kind: 'edit-user'; user: AdminUser }
  | { kind: 'create-lesson' }
  | null;
type Confirmation = {
  title: string;
  description: string;
  label: string;
  action: () => Promise<unknown>;
} | null;

export function AdminPage({ session }: { session: Session }) {
  const t = useUi();
  const { language } = useLanguage();
  const [params] = useSearchParams();
  const rawSection = params.get('section');
  const section: Section =
    rawSection === 'users' ||
    rawSection === 'lessons' ||
    rawSection === 'audit' ||
    rawSection === 'reports' ||
    rawSection === 'settings'
      ? rawSection
      : 'overview';
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const [confirmation, setConfirmation] = useState<Confirmation>(null);
  const [search, setSearch] = useState('');
  const [userPage, setUserPage] = useState(0);
  const [auditPage, setAuditPage] = useState(0);
  const [materialSearch, setMaterialSearch] = useState('');
  const [materialStatus, setMaterialStatus] = useState('all');
  const [materialLevel, setMaterialLevel] = useState('all');
  const [materialOrder, setMaterialOrder] = useState('position');
  const { run, problem, message } = useAdminAction(session);
  const users = useQuery({
    queryKey: ['admin', 'users', search, userPage],
    queryFn: () =>
      api<AdminUser[]>(
        `/admin/users?q=${encodeURIComponent(search)}&offset=${userPage * 50}`,
      ),
    enabled: section === 'users',
  });
  const lessons = useQuery({
    queryKey: ['admin', 'lessons'],
    queryFn: () => api<AdminLesson[]>('/admin/lessons'),
    enabled: section === 'lessons',
  });
  const overview = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => api<AdminOverview>('/admin/overview'),
    enabled: section === 'overview',
  });
  const reports = useQuery({
    queryKey: ['admin', 'reports'],
    queryFn: () => api<AdminReport[]>('/admin/reports'),
    enabled: section === 'reports',
  });
  const audit = useQuery({
    queryKey: ['admin', 'audit', auditPage],
    queryFn: () =>
      api<AdminAuditEvent[]>(`/admin/audit?offset=${auditPage * 50}`),
    enabled: section === 'audit',
  });

  const roleLabel = (role: AdminUser['role']) =>
    ({
      adult: t('Взрослый'),
      parent: t('Родитель'),
      child: t('Ребёнок'),
      teacher: t('Преподаватель'),
    })[role];
  const lessonStatus = (lesson: AdminLesson) =>
    lesson.archived ? 'archived' : lesson.published ? 'published' : 'draft';
  const statusLabel = (lesson: AdminLesson) =>
    lesson.archived
      ? t('Архив')
      : lesson.published
        ? t('Опубликован')
        : t('Черновик');
  const actionLabel = (action: string) =>
    (
      ({
        'user.created': t('Создан пользователь'),
        'user.updated': t('Изменён пользователь'),
        'lesson.created': t('Создан урок'),
        'lesson.updated': t('Изменён урок'),
        'lesson.status_changed': t('Изменён статус урока'),
        'lesson.deleted': t('Удалён урок'),
        'exercise.created': t('Создано упражнение'),
        'exercise.updated': t('Изменено упражнение'),
        'registration.changed': t('Изменена регистрация'),
      }) as Record<string, string>
    )[action] || action;
  const targetLabel = (type: string) =>
    (
      ({
        user: t('Пользователь'),
        lesson: t('Урок'),
        exercise: t('Упражнение'),
        setting: t('Настройка'),
      }) as Record<string, string>
    )[type] || type;
  const visibleLessons = (lessons.data || [])
    .filter(
      (item) =>
        (materialStatus === 'all' || lessonStatus(item) === materialStatus) &&
        (materialLevel === 'all' || item.level === materialLevel) &&
        item.title
          .toLocaleLowerCase()
          .includes(materialSearch.toLocaleLowerCase()),
    )
    .sort((a, b) =>
      materialOrder === 'title'
        ? a.title.localeCompare(b.title, language)
        : a.level.localeCompare(b.level) || a.position - b.position,
    );

  async function saveUser(event: FormEvent<HTMLFormElement>, user?: AdminUser) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!user) {
      const created = await run<AdminUser>('/admin/users', {
        email: form.get('email'),
        name: form.get('name'),
        role: form.get('role'),
        password: form.get('password'),
      });
      if (created) setDrawer(null);
      return;
    }
    const blocked = form.get('is_blocked') === 'yes';
    const nextRole = String(form.get('role') || user.role);
    const update = async () => {
      const saved = await run<AdminUser>(
        `/admin/users/${user.id}`,
        {
          name: form.get('name'),
          role: nextRole,
          is_blocked: blocked,
        },
        'PATCH',
      );
      if (saved) setDrawer(null);
    };
    if (blocked && !user.is_blocked) {
      setConfirmation({
        title: t('Заблокировать вход'),
        description: t(
          'Пользователь потеряет доступ к аккаунту и текущие сессии завершатся.',
        ),
        label: t('Заблокировать'),
        action: update,
      });
    } else if (nextRole !== user.role) {
      setConfirmation({
        title: t('Изменить роль?'),
        description: t(
          'После смены роли текущие сессии пользователя завершатся.',
        ),
        label: t('Сменить роль'),
        action: update,
      });
    } else {
      await update();
    }
  }

  function changeStatus(
    lesson: AdminLesson,
    status: 'published' | 'draft' | 'archived',
  ) {
    const action = () =>
      run(`/admin/lessons/${lesson.id}/status`, { status }, 'PATCH');
    if (status === 'archived' || status === 'draft') {
      setConfirmation({
        title: status === 'archived' ? t('В архив') : t('В черновики'),
        description: t(
          'Урок исчезнет из общего списка. Назначенные задания останутся доступными ученикам.',
        ),
        label: status === 'archived' ? t('В архив') : t('В черновики'),
        action,
      });
    } else {
      void action();
    }
  }

  const titles: Record<Section, string> = {
    overview: t('Обзор'),
    users: t('Пользователи'),
    lessons: t('Материалы'),
    audit: t('Журнал действий'),
    reports: t('Сообщения'),
    settings: t('Настройки платформы'),
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <WorkspaceHeading
        eyebrow={t('Администрирование')}
        title={titles[section]}
        description={
          section === 'overview'
            ? t('Управление платформой и учебными материалами.')
            : undefined
        }
        action={
          section === 'users' ? (
            <button
              type="button"
              className={primaryButton}
              onClick={() => setDrawer({ kind: 'create-user' })}
            >
              <Plus size={16} />
              {t('Создать пользователя')}
            </button>
          ) : section === 'lessons' ? (
            <button
              type="button"
              className={primaryButton}
              onClick={() => setDrawer({ kind: 'create-lesson' })}
            >
              <Plus size={16} />
              {t('Добавить новый урок')}
            </button>
          ) : undefined
        }
      />
      <Message error={problem} success={message} />

      {section === 'overview' &&
        (overview.isLoading ? (
          <Loading />
        ) : overview.error ? (
          <ErrorView message={overview.error.message} />
        ) : (
          <div className="space-y-7">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className={`${panel} px-5 py-4`}>
                <p className="text-xs font-medium text-stone-500 dark:text-slate-400">
                  {t('Всего материалов')}
                </p>
                <p className="mt-2 text-2xl font-semibold">
                  {overview.data?.materials ?? 0}
                </p>
              </div>
              <div className={`${panel} px-5 py-4`}>
                <p className="text-xs font-medium text-stone-500 dark:text-slate-400">
                  {t('Опубликовано уроков')}
                </p>
                <p className="mt-2 text-2xl font-semibold">
                  {overview.data?.published ?? 0}
                </p>
              </div>
              <div className={`${panel} px-5 py-4`}>
                <p className="text-xs font-medium text-stone-500 dark:text-slate-400">
                  {t('Саморегистрация')}
                </p>
                <p className="mt-2 text-lg font-semibold">
                  {overview.data?.signup_open ? t('Открыта') : t('Закрыта')}
                </p>
              </div>
              <div className={`${panel} px-5 py-4`}>
                <p className="text-xs font-medium text-stone-500 dark:text-slate-400">
                  {t('Регистраций')}
                </p>
                <p className="mt-2 text-2xl font-semibold">
                  {overview.data?.registrations ?? 0}
                </p>
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Link
                className={`${panel} block px-5 py-5 transition hover:border-emerald-300`}
                to="/admin?section=users"
              >
                <h2 className="font-semibold">{t('Пользователи')}</h2>
                <p className="mt-1 text-sm text-stone-500 dark:text-slate-400">
                  {t('Роли, доступ и блокировка аккаунтов.')}
                </p>
              </Link>
              <Link
                className={`${panel} block px-5 py-5 transition hover:border-emerald-300`}
                to="/admin?section=lessons"
              >
                <h2 className="font-semibold">{t('Материалы')}</h2>
                <p className="mt-1 text-sm text-stone-500 dark:text-slate-400">
                  {t('Публикация и управление системными уроками.')}
                </p>
              </Link>
            </div>
          </div>
        ))}

      {section === 'users' && (
        <>
          <div className="mb-4 flex items-center gap-2">
            <div className="relative w-full max-w-sm">
              <Search
                size={16}
                className="absolute top-1/2 left-3 -translate-y-1/2 text-stone-400"
              />
              <input
                className={`${field} pl-9`}
                aria-label={t('Поиск пользователей')}
                placeholder={t('Поиск пользователей')}
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setUserPage(0);
                }}
              />
            </div>
          </div>
          {users.isLoading ? (
            <Loading />
          ) : users.error ? (
            <ErrorView message={users.error.message} />
          ) : !users.data?.length ? (
            <EmptyState
              title={t('Пользователи не найдены')}
              text={t('Попробуйте изменить поисковый запрос.')}
            />
          ) : (
            <div className={tableWrap}>
              <table className={table}>
                <thead>
                  <tr>
                    <th className={th}>{t('Пользователь')}</th>
                    <th className={th}>{t('Роль')}</th>
                    <th className={th}>{t('Статус')}</th>
                    <th className={th}>{t('Дата создания')}</th>
                    <th className={th}>{t('Действия')}</th>
                  </tr>
                </thead>
                <tbody>
                  {users.data.map((user) => (
                    <tr
                      key={user.id}
                      className="hover:bg-stone-50/60 dark:hover:bg-slate-800/40"
                    >
                      <td className={td}>
                        <div
                          className="max-w-64 truncate font-medium text-stone-900 dark:text-white"
                          title={user.name}
                        >
                          {user.name}
                        </div>
                        <div
                          className="max-w-64 truncate text-xs text-stone-500 dark:text-slate-400"
                          title={user.email || user.username || ''}
                        >
                          {user.email || user.username}
                        </div>
                      </td>
                      <td className={td}>
                        {user.is_superuser
                          ? t('Администратор')
                          : roleLabel(user.role)}
                      </td>
                      <td className={td}>
                        <Pill tone={user.is_blocked ? 'orange' : 'green'}>
                          {user.is_blocked ? t('Заблокирован') : t('Активен')}
                        </Pill>
                      </td>
                      <td className={td}>
                        {new Date(user.created_at).toLocaleDateString(
                          language === 'ru' ? 'ru-RU' : 'en-US',
                        )}
                      </td>
                      <td className={td}>
                        <button
                          type="button"
                          className={quietButton}
                          onClick={() => setDrawer({ kind: 'edit-user', user })}
                        >
                          {t('Редактировать')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-4 flex items-center justify-end gap-3">
            <button
              type="button"
              className={quietButton}
              disabled={userPage === 0}
              onClick={() => setUserPage((page) => page - 1)}
            >
              {t('Назад')}
            </button>
            <span className="text-sm text-stone-500">{userPage + 1}</span>
            <button
              type="button"
              className={quietButton}
              disabled={(users.data?.length || 0) < 50}
              onClick={() => setUserPage((page) => page + 1)}
            >
              {t('Далее')}
            </button>
          </div>
        </>
      )}

      {section === 'lessons' && (
        <>
          <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(200px,1fr)_auto_auto_auto]">
            <input
              className={field}
              aria-label={t('Поиск материалов')}
              placeholder={t('Поиск материалов')}
              value={materialSearch}
              onChange={(event) => setMaterialSearch(event.target.value)}
            />
            <Select
              ariaLabel={t('Статус')}
              value={materialStatus}
              onValueChange={setMaterialStatus}
              options={[
                { value: 'all', label: t('Все статусы'), indicator: 'gray' },
                {
                  value: 'published',
                  label: t('Опубликован'),
                  indicator: 'green',
                },
                { value: 'draft', label: t('Черновик'), indicator: 'amber' },
                { value: 'archived', label: t('Архив'), indicator: 'gray' },
              ]}
            />
            <Select
              ariaLabel={t('Уровень')}
              value={materialLevel}
              onValueChange={setMaterialLevel}
              options={[
                { value: 'all', label: t('Все уровни') },
                { value: 'A1', label: 'A1' },
                { value: 'A2', label: 'A2' },
              ]}
            />
            <Select
              ariaLabel={t('Сортировка')}
              value={materialOrder}
              onValueChange={setMaterialOrder}
              options={[
                { value: 'position', label: t('По порядку') },
                { value: 'title', label: t('По названию') },
              ]}
            />
          </div>
          {lessons.isLoading ? (
            <Loading />
          ) : lessons.error ? (
            <ErrorView message={lessons.error.message} />
          ) : !visibleLessons.length ? (
            <EmptyState
              title={t('Материалы не найдены')}
              text={t('Измените фильтры или создайте новый урок.')}
            />
          ) : (
            <div className={tableWrap}>
              <table className={table}>
                <thead>
                  <tr>
                    <th className={th}>{t('Урок')}</th>
                    <th className={th}>{t('Уровень')}</th>
                    <th className={th}>{t('Статус')}</th>
                    <th className={th}>{t('Упражнения')}</th>
                    <th className={th}>{t('Действия')}</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleLessons.map((lesson) => (
                    <tr
                      key={lesson.id}
                      className="hover:bg-stone-50/60 dark:hover:bg-slate-800/40"
                    >
                      <td className={td}>
                        <span
                          className="block max-w-xs truncate font-medium text-stone-900 dark:text-white"
                          title={lesson.title}
                        >
                          {lesson.title}
                        </span>
                        <span className="text-xs text-stone-500">
                          #{lesson.position}
                        </span>
                      </td>
                      <td className={td}>{lesson.level}</td>
                      <td className={td}>
                        <Pill
                          tone={
                            lesson.archived
                              ? 'gray'
                              : lesson.published
                                ? 'green'
                                : 'orange'
                          }
                        >
                          {statusLabel(lesson)}
                        </Pill>
                      </td>
                      <td className={td}>{lesson.exercises.length}</td>
                      <td className={td}>
                        <ActionMenu>
                          <Link to={`/admin/lessons/${lesson.id}/preview`}>
                            {t('Предпросмотр')}
                          </Link>
                          {!lesson.archived && (
                            <Link to={`/admin/lessons/${lesson.id}`}>
                              {t('Редактировать')}
                            </Link>
                          )}
                          {!lesson.archived && !lesson.published && (
                            <button
                              type="button"
                              onClick={() => changeStatus(lesson, 'published')}
                            >
                              {t('Опубликовать')}
                            </button>
                          )}
                          {lesson.published && (
                            <button
                              type="button"
                              onClick={() => changeStatus(lesson, 'draft')}
                            >
                              {t('В черновики')}
                            </button>
                          )}
                          {!lesson.archived && (
                            <button
                              type="button"
                              onClick={() => changeStatus(lesson, 'archived')}
                            >
                              {t('В архив')}
                            </button>
                          )}
                          {lesson.archived && (
                            <button
                              type="button"
                              onClick={() => changeStatus(lesson, 'draft')}
                            >
                              {t('Восстановить')}
                            </button>
                          )}
                          {!lesson.published && (
                            <button
                              type="button"
                              className="text-rose-700 dark:text-rose-300"
                              onClick={() =>
                                setConfirmation({
                                  title: t('Удалить урок без истории?'),
                                  description: t(
                                    'Это действие нельзя отменить. Урок с назначениями или ответами удалить не получится.',
                                  ),
                                  label: t('Удалить'),
                                  action: () =>
                                    run(
                                      `/admin/lessons/${lesson.id}`,
                                      {},
                                      'DELETE',
                                    ),
                                })
                              }
                            >
                              {t('Удалить')}
                            </button>
                          )}
                        </ActionMenu>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {section === 'audit' &&
        (audit.isLoading ? (
          <Loading />
        ) : audit.error ? (
          <ErrorView message={audit.error.message} />
        ) : (
          <>
            {!audit.data?.length ? (
              <EmptyState title={t('Записей пока нет')} />
            ) : (
              <div className={tableWrap}>
                <table className={table}>
                  <thead>
                    <tr>
                      <th className={th}>{t('Дата')}</th>
                      <th className={th}>{t('Событие')}</th>
                      <th className={th}>{t('Администратор')}</th>
                      <th className={th}>{t('Объект')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audit.data.map((event) => (
                      <tr
                        key={event.id}
                        className="hover:bg-stone-50/60 dark:hover:bg-slate-800/40"
                      >
                        <td className={td}>
                          <time>
                            {new Date(event.created_at).toLocaleString(
                              language === 'ru' ? 'ru-RU' : 'en-US',
                            )}
                          </time>
                        </td>
                        <td className={td}>{actionLabel(event.action)}</td>
                        <td className={td}>#{event.actor_id}</td>
                        <td className={td}>
                          {targetLabel(event.target_type)} #{event.target_id}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="mt-4 flex items-center justify-end gap-3">
              <button
                type="button"
                className={quietButton}
                disabled={auditPage === 0}
                onClick={() => setAuditPage((page) => page - 1)}
              >
                {t('Назад')}
              </button>
              <span className="text-sm text-stone-500">{auditPage + 1}</span>
              <button
                type="button"
                className={quietButton}
                disabled={(audit.data?.length || 0) < 50}
                onClick={() => setAuditPage((page) => page + 1)}
              >
                {t('Далее')}
              </button>
            </div>
          </>
        ))}

      {section === 'reports' &&
        (reports.isLoading ? (
          <Loading />
        ) : reports.error ? (
          <ErrorView message={reports.error.message} />
        ) : !reports.data?.length ? (
          <EmptyState title={t('Сообщений пока нет.')} />
        ) : (
          <div className={tableWrap}>
            <table className={table}>
              <thead>
                <tr>
                  <th className={th}>{t('Пользователь')}</th>
                  <th className={th}>{t('Сообщение')}</th>
                </tr>
              </thead>
              <tbody>
                {reports.data.map((report) => (
                  <tr
                    key={report.id}
                    className="hover:bg-stone-50/60 dark:hover:bg-slate-800/40"
                  >
                    <td className={td}>{report.user_name}</td>
                    <td className={td}>
                      <p className="max-w-3xl whitespace-pre-line text-sm">
                        {report.message}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {section === 'settings' && (
        <section className={`${panel} max-w-2xl p-5 sm:p-6`}>
          <div className="flex items-start gap-3">
            <Settings2 className="mt-0.5 text-emerald-700" size={20} />
            <div>
              <h2 className="font-semibold">{t('Саморегистрация')}</h2>
              <p className="mt-1 text-sm leading-6 text-stone-500 dark:text-slate-400">
                {t('Открывайте регистрацию после проверки условий запуска.')}
              </p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-stone-100 pt-5 dark:border-slate-800">
            <Pill tone={session.signup_open ? 'green' : 'gray'}>
              {session.signup_open ? t('Открыта') : t('Закрыта')}
            </Pill>
            <button
              type="button"
              className={quietButton}
              onClick={() =>
                setConfirmation({
                  title: session.signup_open
                    ? t('Закрыть регистрацию')
                    : t('Открыть регистрацию'),
                  description: t(
                    'Изменение сразу повлияет на возможность создания новых аккаунтов.',
                  ),
                  label: session.signup_open
                    ? t('Закрыть регистрацию')
                    : t('Открыть регистрацию'),
                  action: () =>
                    run(
                      '/admin/registration',
                      { open: !session.signup_open },
                      'PATCH',
                    ),
                })
              }
            >
              {session.signup_open
                ? t('Закрыть регистрацию')
                : t('Открыть регистрацию')}
            </button>
          </div>
        </section>
      )}

      {drawer && (
        <Drawer
          title={
            drawer.kind === 'create-user'
              ? t('Создать пользователя')
              : drawer.kind === 'edit-user'
                ? t('Редактировать пользователя')
                : t('Добавить новый урок')
          }
          onClose={() => setDrawer(null)}
        >
          <div className="mb-4">
            <Message error={problem} />
          </div>
          {drawer.kind === 'create-lesson' ? (
            <LessonCreateForm
              onCreate={async (lesson) => {
                const result = await run<{ id: number }>(
                  '/admin/lessons',
                  lesson,
                );
                if (result) setDrawer(null);
              }}
            />
          ) : (
            <form
              key={drawer.kind === 'edit-user' ? drawer.user.id : 'new'}
              className="grid gap-4"
              onSubmit={(event) =>
                saveUser(
                  event,
                  drawer.kind === 'edit-user' ? drawer.user : undefined,
                )
              }
            >
              {drawer.kind === 'create-user' && (
                <Label title={t('Email')}>
                  <input className={field} name="email" type="email" required />
                </Label>
              )}
              <Label title={t('Имя')}>
                <input
                  className={field}
                  name="name"
                  defaultValue={
                    drawer.kind === 'edit-user' ? drawer.user.name : ''
                  }
                  required
                />
              </Label>
              <Label title={t('Роль')}>
                <Select
                  name="role"
                  ariaLabel={t('Роль')}
                  defaultValue={
                    drawer.kind === 'edit-user' ? drawer.user.role : 'adult'
                  }
                  disabled={
                    drawer.kind === 'edit-user' &&
                    (drawer.user.is_superuser || drawer.user.role === 'child')
                  }
                  options={[
                    { value: 'adult', label: t('Взрослый') },
                    { value: 'parent', label: t('Родитель') },
                    ...(drawer.kind === 'edit-user'
                      ? [{ value: 'child', label: t('Ребёнок') }]
                      : []),
                    { value: 'teacher', label: t('Преподаватель') },
                  ]}
                />
              </Label>
              {drawer.kind === 'create-user' && (
                <Label title={t('Пароль')}>
                  <input
                    className={field}
                    name="password"
                    type="password"
                    minLength={12}
                    autoComplete="new-password"
                    required
                  />
                </Label>
              )}
              {drawer.kind === 'edit-user' && (
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="is_blocked"
                    value="yes"
                    defaultChecked={drawer.user.is_blocked}
                    disabled={drawer.user.is_superuser}
                  />
                  {t('Заблокировать вход')}
                </label>
              )}
              <button type="submit" className={primaryButton}>
                {drawer.kind === 'create-user'
                  ? t('Создать пользователя')
                  : t('Сохранить')}
              </button>
            </form>
          )}
        </Drawer>
      )}
      {confirmation && (
        <ConfirmDialog
          title={confirmation.title}
          description={confirmation.description}
          confirmLabel={confirmation.label}
          onClose={() => setConfirmation(null)}
          onConfirm={() => {
            void confirmation.action();
            setConfirmation(null);
          }}
        />
      )}
    </div>
  );
}
