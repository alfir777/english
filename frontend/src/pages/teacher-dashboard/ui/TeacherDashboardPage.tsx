import { useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  Check,
  ChevronRight,
  Eye,
  GraduationCap,
  KeyRound,
  Link2,
  Plus,
  Search,
  Send,
  UserRoundPlus,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Assignment } from '@/entities/assignment';
import type { Lesson } from '@/entities/lesson';
import type { Session } from '@/entities/session';
import type {
  StudentDetail,
  StudentInvitation,
  StudentList,
  StudentProfile,
} from '@/entities/student-profile';
import type { TeacherData } from '@/entities/teacher';
import { UpcomingLessons } from '@/features/schedule';
import {
  InvitationDialog,
  ProvisionStudentForm,
  type ProvisionValues,
  StudentCredentialsDialog,
  StudentForm,
  useStudentAction,
} from '@/features/student-management';
import { useTeacherAction } from '@/features/teacher-management';
import { api, mutate } from '@/shared/api';
import { useUi } from '@/shared/i18n';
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
  WorkspaceHeading,
} from '@/shared/ui';

type View = 'workspace' | 'materials' | 'assignments';
type DrawerMode =
  | 'choose'
  | 'create'
  | 'create-invite'
  | 'create-access'
  | 'provision'
  | 'edit'
  | null;
type Confirmation = {
  title: string;
  description: string;
  label: string;
  action: () => Promise<unknown>;
} | null;

export function TeacherDashboardPage({ session }: { session: Session }) {
  const t = useUi();
  const [params, setParams] = useSearchParams();
  const view: View =
    params.get('view') === 'materials' || params.get('view') === 'assignments'
      ? (params.get('view') as View)
      : 'workspace';
  const { data, error, isLoading } = useQuery({
    queryKey: ['teacher'],
    queryFn: () => api<TeacherData>('/teacher'),
  });
  const profiles = useQuery({
    queryKey: ['students'],
    queryFn: () => api<StudentList>('/teacher/students'),
  });
  const requestedId = Number(params.get('student'));
  const selectedProfile =
    profiles.data?.students.find((item) => item.id === requestedId) ||
    profiles.data?.students.find((item) => !item.archived) ||
    profiles.data?.students[0];
  const profileId = selectedProfile?.id || 0;
  const detail = useQuery({
    queryKey: ['students', profileId],
    queryFn: () => api<StudentDetail>(`/teacher/students/${profileId}`),
    enabled: profileId > 0,
  });
  const studentAction = useStudentAction(session);
  const teacherAction = useTeacherAction(session);
  const [drawer, setDrawer] = useState<DrawerMode>(null);
  const [invitationModal, setInvitationModal] = useState<{
    student: StudentProfile;
    invitation: StudentInvitation;
  } | null>(null);
  const [credentials, setCredentials] = useState<{
    username: string;
    temporary_password: string;
  } | null>(null);
  const [provisionTarget, setProvisionTarget] = useState<StudentProfile | null>(
    null,
  );
  const [confirmation, setConfirmation] = useState<Confirmation>(null);
  const [studentSearch, setStudentSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [materialSearch, setMaterialSearch] = useState('');
  const [level, setLevel] = useState('all');

  function updateParams(next: { view?: View; student?: number }) {
    const values = new URLSearchParams(params);
    if (next.view) {
      if (next.view === 'workspace') values.delete('view');
      else values.set('view', next.view);
    }
    if (next.student) values.set('student', String(next.student));
    setParams(values);
  }

  async function openStudentPreview(profile: StudentProfile) {
    try {
      const result = await mutate<{ has_account: boolean }>(
        `/teacher/students/${profile.id}/preview`,
        session.csrf,
        {},
      );
      // Starting preview changes the effective identity. The generic student
      // action hook invalidates teacher queries, which would refetch them
      // under the read-only preview context and produce expected 403 responses.
      window.location.assign(
        result.has_account ? '/dashboard' : '/student-preview',
      );
    } catch (cause) {
      studentAction.setProblem((cause as Error).message);
    }
  }

  if (isLoading || profiles.isLoading) return <Loading />;
  if (error || profiles.error || !data || !profiles.data)
    return <ErrorView message={error?.message || profiles.error?.message} />;
  const teacherData = data;
  const student = detail.data?.id === profileId ? detail.data : null;
  const learner = student?.status === 'connected' ? student.learner : null;
  const assignments = learner
    ? data.assignments.filter((item) => item.learner_id === learner.id)
    : [];
  const published = data.lessons.filter((item) => item.published);
  const materials = published
    .filter(
      (item) =>
        (level === 'all' || item.level === level) &&
        `${item.title} ${item.objective}`
          .toLocaleLowerCase()
          .includes(materialSearch.toLocaleLowerCase()),
    )
    .sort((a, b) => a.level.localeCompare(b.level) || a.position - b.position);
  const filteredStudents = profiles.data.students.filter(
    (item) =>
      (statusFilter === 'archived'
        ? item.archived
        : !item.archived &&
          (statusFilter === 'active' || item.status === statusFilter)) &&
      item.name.toLocaleLowerCase().includes(studentSearch.toLocaleLowerCase()),
  );
  const statusLabel = (item: StudentProfile) =>
    item.archived
      ? t('В архиве')
      : item.status === 'connected'
        ? t('Подключён')
        : item.status === 'pending_activation'
          ? t('Ожидает активации')
          : item.status === 'invited'
            ? t('Приглашён')
            : item.status === 'disconnected'
              ? t('Связь отозвана')
              : t('Без аккаунта');
  const statusTone = (item: StudentProfile): 'green' | 'orange' | 'gray' =>
    item.status === 'connected' && !item.archived
      ? 'green'
      : item.status === 'disconnected' ||
          item.status === 'invited' ||
          item.status === 'pending_activation'
        ? 'orange'
        : 'gray';

  async function saveStudent(values: {
    name: string;
    level: string;
    notes: string;
  }) {
    if (drawer === 'edit' && student) {
      const result = await studentAction.run<{ student: StudentProfile }>(
        `/teacher/students/${student.id}`,
        values,
        'PATCH',
      );
      if (result) setDrawer(null);
      return;
    }
    const result = await studentAction.run<{ student: StudentProfile }>(
      '/teacher/students',
      values,
    );
    if (!result) return;
    updateParams({ view: 'workspace', student: result.student.id });
    if (drawer === 'create-invite') {
      const invited = await studentAction.run<{
        invitation: StudentInvitation;
      }>(`/teacher/students/${result.student.id}/invitations`);
      if (invited)
        setInvitationModal({
          student: result.student,
          invitation: invited.invitation,
        });
    }
    setDrawer(null);
  }

  async function provisionStudent(values: ProvisionValues) {
    let target: StudentProfile | null = provisionTarget || student;
    if (drawer === 'create-access') {
      const created = await studentAction.run<{ student: StudentProfile }>(
        '/teacher/students',
        { name: values.name, level: values.level, notes: values.notes },
      );
      if (!created) return;
      updateParams({ view: 'workspace', student: created.student.id });
      target = created.student;
      setProvisionTarget(created.student);
    }
    if (!target) return;
    const result = await studentAction.run<{
      username: string;
      temporary_password: string;
    }>(`/teacher/students/${target.id}/provision`, {
      username: values.username,
    });
    if (result) {
      setDrawer(null);
      setProvisionTarget(null);
      setCredentials(result);
    } else if (drawer === 'create-access') {
      setDrawer('provision');
    }
  }

  async function resetTemporaryPassword(profileId: number) {
    const result = await studentAction.run<{
      username: string;
      temporary_password: string;
    }>(`/teacher/students/${profileId}/temporary-password`);
    if (result) setCredentials(result);
  }

  async function openInvitation(profile: StudentDetail) {
    const existing = profile.invitations.find(
      (item) => item.status === 'pending',
    );
    if (existing) {
      setInvitationModal({ student: profile, invitation: existing });
      return;
    }
    const result = await studentAction.run<{ invitation: StudentInvitation }>(
      `/teacher/students/${profile.id}/invitations`,
    );
    if (result)
      setInvitationModal({ student: profile, invitation: result.invitation });
  }

  async function reissueInvitation() {
    if (!invitationModal) return;
    const result = await studentAction.run<{ invitation: StudentInvitation }>(
      `/teacher/students/${invitationModal.student.id}/invitations/reissue`,
    );
    if (result)
      setInvitationModal({ ...invitationModal, invitation: result.invitation });
  }

  async function revokeInvitation() {
    if (!invitationModal) return;
    const { student: profile, invitation } = invitationModal;
    const result = await studentAction.run(
      `/teacher/students/${profile.id}/invitations/${invitation.id}/revoke`,
    );
    if (result)
      setInvitationModal({
        student: profile,
        invitation: { ...invitation, status: 'revoked' },
      });
  }

  function materialRow(lesson: Lesson) {
    const assigned =
      learner &&
      teacherData.assignments.some(
        (item) =>
          item.learner_id === learner.id && item.lesson_id === lesson.id,
      );
    const progress = learner?.progress[lesson.id];
    return (
      <div
        key={lesson.id}
        className="flex flex-wrap items-center gap-3 border-b border-stone-100 px-4 py-3 last:border-b-0 dark:border-slate-800 sm:flex-nowrap"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
          <BookOpen size={17} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium" title={lesson.title}>
            {lesson.title}
          </p>
          <p className="text-xs text-stone-500 dark:text-slate-400">
            {lesson.level} · {t('Урок')} {lesson.position}
            {progress ? ` · ${progress.passed}/${progress.total}` : ''}
          </p>
        </div>
        {learner && (
          <button
            type="button"
            className={quietButton}
            disabled={!!assigned}
            onClick={() =>
              teacherAction.run('/teacher/assignments', {
                learner_id: learner.id,
                lesson_id: lesson.id,
              })
            }
          >
            {assigned ? (
              <>
                <Check size={15} />
                {t('Назначен')}
              </>
            ) : (
              <>
                <Send size={15} />
                {t('Назначить')}
              </>
            )}
          </button>
        )}
      </div>
    );
  }

  function assignmentRow(assignment: Assignment) {
    const status = assignment.feedback
      ? t('С отзывом')
      : assignment.submission
        ? t('На проверке')
        : t('Ожидает ответа');
    return (
      <details
        key={assignment.id}
        className="group border-b border-stone-100 last:border-b-0 dark:border-slate-800"
      >
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-3 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:hover:bg-slate-800/50 sm:flex-nowrap">
          <span className="min-w-0 flex-1">
            <span
              className="block truncate text-sm font-medium"
              title={assignment.lesson_title}
            >
              {assignment.lesson_title}
            </span>
            <span className="block text-xs text-stone-500 dark:text-slate-400">
              {assignment.learner_name}
            </span>
          </span>
          <Pill
            tone={
              assignment.feedback
                ? 'green'
                : assignment.submission
                  ? 'orange'
                  : 'gray'
            }
          >
            {status}
          </Pill>
          <ChevronRight
            size={16}
            className="text-stone-400 transition-transform group-open:rotate-90"
          />
        </summary>
        <div className="border-t border-stone-100 px-4 py-4 dark:border-slate-800">
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-slate-400">
            {t('Ответ ученика')}
          </p>
          <p className="mt-2 whitespace-pre-line text-sm text-stone-700 dark:text-slate-200">
            {assignment.submission || t('Ответ пока не отправлен.')}
          </p>
          <form
            className="mt-5 grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void teacherAction.run(
                `/teacher/assignments/${assignment.id}`,
                {
                  feedback: String(
                    new FormData(event.currentTarget).get('feedback') || '',
                  ),
                },
                'PATCH',
              );
            }}
          >
            <Label title={t('Обратная связь')}>
              <textarea
                className={field}
                name="feedback"
                defaultValue={assignment.feedback}
                rows={2}
                maxLength={5000}
              />
            </Label>
            <button
              type="submit"
              className={`${primaryButton} justify-self-start`}
            >
              {t('Сохранить отзыв')}
            </button>
          </form>
        </div>
      </details>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <WorkspaceHeading
        eyebrow={session.user?.name}
        title={t('Рабочий журнал')}
        description={t('Ученики, материалы и домашние задания в одном месте.')}
        action={
          <button
            type="button"
            className={primaryButton}
            onClick={() => setDrawer('choose')}
          >
            <Plus size={16} />
            {t('Добавить ученика')}
          </button>
        }
      />
      <Message
        error={studentAction.problem || teacherAction.problem}
        success={studentAction.message || teacherAction.message}
      />
      <div className="mb-5">
        <UpcomingLessons audience="teacher" />
      </div>
      <div className="mb-5 flex flex-wrap gap-2 border-b border-stone-200 pb-3 dark:border-slate-800 md:hidden">
        {(
          [
            ['workspace', t('Ученики')],
            ['materials', t('Материалы')],
            ['assignments', t('Задания')],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={view === key ? primaryButton : quietButton}
            onClick={() => updateParams({ view: key })}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[245px_minmax(0,1fr)]">
        <aside
          className={
            panel +
            ' h-fit overflow-hidden ' +
            (view !== 'workspace' ? 'hidden lg:block' : '')
          }
        >
          <div className="border-b border-stone-100 p-4 dark:border-slate-800">
            <h2 className="text-sm font-semibold">{t('Мои ученики')}</h2>
            <div className="relative mt-3">
              <Search
                size={15}
                className="absolute top-1/2 left-3 -translate-y-1/2 text-stone-400"
              />
              <input
                className={`${field} py-2 pl-9 text-sm`}
                aria-label={t('Поиск учеников')}
                placeholder={t('Поиск учеников')}
                value={studentSearch}
                onChange={(event) => setStudentSearch(event.target.value)}
              />
            </div>
            <Select
              className="mt-2 py-2 text-sm"
              ariaLabel={t('Статус подключения')}
              value={statusFilter}
              onValueChange={setStatusFilter}
              options={[
                {
                  value: 'active',
                  label: t('Все активные'),
                  indicator: 'green',
                },
                { value: 'local', label: t('Без аккаунта'), indicator: 'gray' },
                {
                  value: 'invited',
                  label: t('Приглашённые'),
                  indicator: 'blue',
                },
                {
                  value: 'pending_activation',
                  label: t('Ожидают активации'),
                  indicator: 'amber',
                },
                {
                  value: 'connected',
                  label: t('Подключённые'),
                  indicator: 'green',
                },
                {
                  value: 'disconnected',
                  label: t('Связь отозвана'),
                  indicator: 'red',
                },
                { value: 'archived', label: t('В архиве'), indicator: 'gray' },
              ]}
            />
          </div>
          <div className="max-h-[70vh] overflow-y-auto p-2">
            {filteredStudents.length ? (
              filteredStudents.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-current={
                    selectedProfile?.id === item.id ? 'true' : undefined
                  }
                  onClick={() =>
                    updateParams({ view: 'workspace', student: item.id })
                  }
                  className={
                    'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition focus-visible:outline-2 focus-visible:outline-emerald-600 ' +
                    (selectedProfile?.id === item.id
                      ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-900/30 dark:text-emerald-100'
                      : 'hover:bg-stone-50 dark:hover:bg-slate-800')
                  }
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                    <GraduationCap size={16} />
                  </span>
                  <span className="min-w-0">
                    <span
                      className="block truncate text-sm font-medium"
                      title={item.name}
                    >
                      {item.name}
                    </span>
                    <span className="block text-xs text-stone-500 dark:text-slate-400">
                      {item.level} · {statusLabel(item)}
                    </span>
                  </span>
                </button>
              ))
            ) : (
              <p className="px-3 py-4 text-sm text-stone-500 dark:text-slate-400">
                {profiles.data.students.length
                  ? t('Ученики не найдены')
                  : t('Учеников пока нет.')}
              </p>
            )}
          </div>
        </aside>
        <div className="min-w-0 space-y-7">
          {view === 'workspace' &&
            (selectedProfile ? (
              detail.isLoading ? (
                <Loading />
              ) : detail.error || !student ? (
                <ErrorView message={detail.error?.message} />
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                        {t('Карточка ученика')}
                      </p>
                      <h2 className="mt-1 text-xl font-semibold tracking-tight">
                        {student.name}
                      </h2>
                      <p className="mt-1 text-sm text-stone-500 dark:text-slate-400">
                        {student.level} · {statusLabel(student)}
                      </p>
                      {student.account_username && (
                        <p className="mt-1 text-xs text-stone-500 dark:text-slate-400">
                          {t('Логин')}: {student.account_username}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Pill tone={statusTone(student)}>
                        {statusLabel(student)}
                      </Pill>
                      {!student.archived &&
                        (student.status === 'connected' ||
                          student.account_id === null) && (
                          <button
                            type="button"
                            className={quietButton}
                            onClick={() => void openStudentPreview(student)}
                          >
                            <Eye size={15} />
                            {t('Посмотреть глазами ученика')}
                          </button>
                        )}
                      <ActionMenu>
                        {!student.archived && (
                          <Link to={`/schedule?student=${student.id}&new=1`}>
                            {t('Запланировать занятие')}
                          </Link>
                        )}
                        <button type="button" onClick={() => setDrawer('edit')}>
                          {t('Редактировать')}
                        </button>
                        {!student.archived && student.account_id === null && (
                          <button
                            type="button"
                            onClick={() => {
                              setProvisionTarget(student);
                              setDrawer('provision');
                            }}
                          >
                            {t('Выдать доступ')}
                          </button>
                        )}
                        {student.status === 'pending_activation' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmation({
                                title: t('Выдать новый временный пароль?'),
                                description: t(
                                  'Прежний временный пароль перестанет работать. Новые данные будут показаны один раз.',
                                ),
                                label: t('Выдать новый пароль'),
                                action: () =>
                                  resetTemporaryPassword(student.id),
                              })
                            }
                          >
                            {t('Новый временный пароль')}
                          </button>
                        )}
                        {!student.archived &&
                          student.status !== 'connected' &&
                          student.status !== 'pending_activation' && (
                            <button
                              type="button"
                              onClick={() => void openInvitation(student)}
                            >
                              {t('Пригласить по ссылке')}
                            </button>
                          )}
                        {student.status === 'connected' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmation({
                                title: t('Отозвать связь?'),
                                description: t(
                                  'Преподаватель перестанет видеть прогресс и ответы этого аккаунта. Карточка и заметки сохранятся.',
                                ),
                                label: t('Отозвать связь'),
                                action: () =>
                                  studentAction.run(
                                    '/teacher/students/' +
                                      student.id +
                                      '/connection/revoke',
                                  ),
                              })
                            }
                          >
                            {t('Отозвать связь')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmation({
                              title: student.archived
                                ? t('Восстановить карточку?')
                                : t('Архивировать карточку?'),
                              description: student.archived
                                ? t(
                                    'Карточка снова появится в активном списке.',
                                  )
                                : t(
                                    'Приглашения и связь будут отозваны. Карточка и заметки сохранятся.',
                                  ),
                              label: student.archived
                                ? t('Восстановить')
                                : t('Архивировать'),
                              action: () =>
                                studentAction.run(
                                  '/teacher/students/' +
                                    student.id +
                                    '/archive',
                                  { archived: !student.archived },
                                  'PATCH',
                                ),
                            })
                          }
                        >
                          {student.archived
                            ? t('Восстановить')
                            : t('Архивировать')}
                        </button>
                      </ActionMenu>
                    </div>
                  </div>
                  {student.notes && (
                    <div className={`${panel} px-4 py-3`}>
                      <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-slate-400">
                        {t('Контекст для занятий')}
                      </p>
                      <p className="mt-2 whitespace-pre-line text-sm">
                        {student.notes}
                      </p>
                    </div>
                  )}
                  <section>
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <h3 className="text-base font-semibold">
                        {t('Заметки и история')}
                      </h3>
                    </div>
                    <div className={`${panel} p-4`}>
                      {!student.archived && (
                        <form
                          onSubmit={(event: FormEvent<HTMLFormElement>) => {
                            event.preventDefault();
                            const form = event.currentTarget;
                            const value = String(
                              new FormData(form).get('text') || '',
                            );
                            void studentAction
                              .run(`/teacher/students/${student.id}/notes`, {
                                text: value,
                              })
                              .then((result) => {
                                if (result) form.reset();
                              });
                          }}
                          className="flex flex-col gap-2 sm:flex-row"
                        >
                          <input
                            className={`${field} flex-1`}
                            name="text"
                            required
                            maxLength={2000}
                            aria-label={t('Новая заметка')}
                            placeholder={t('Новая заметка')}
                          />
                          <button
                            type="submit"
                            className={quietButton}
                            disabled={studentAction.busy}
                          >
                            {t('Добавить заметку')}
                          </button>
                        </form>
                      )}
                      {student.timeline.length ? (
                        <div className="mt-3 divide-y divide-stone-100 dark:divide-slate-800">
                          {student.timeline.map((note) => (
                            <div key={note.id} className="py-3">
                              <p className="whitespace-pre-line text-sm">
                                {note.text}
                              </p>
                              <time
                                dateTime={note.created_at}
                                className="mt-1 block text-xs text-stone-500 dark:text-slate-400"
                              >
                                {new Date(note.created_at).toLocaleDateString()}
                              </time>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-3 text-sm text-stone-500 dark:text-slate-400">
                          {t('Заметок пока нет.')}
                        </p>
                      )}
                    </div>
                  </section>
                  <section>
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <h3 className="text-base font-semibold">
                        {t('Приглашения')}
                      </h3>
                      {!student.archived &&
                        student.status !== 'connected' &&
                        student.status !== 'pending_activation' && (
                          <button
                            type="button"
                            className={quietButton}
                            onClick={() => void openInvitation(student)}
                            disabled={studentAction.busy}
                          >
                            <Link2 size={15} />
                            {student.invitations.some(
                              (item) => item.status === 'pending',
                            )
                              ? t('Открыть приглашение')
                              : t('Создать ссылку')}
                          </button>
                        )}
                    </div>
                    {student.invitations.length ? (
                      <div className={panel}>
                        {student.invitations.map((item) => (
                          <button
                            type="button"
                            key={item.id}
                            onClick={() =>
                              setInvitationModal({ student, invitation: item })
                            }
                            className="flex w-full flex-wrap items-center gap-3 border-b border-stone-100 px-4 py-3 text-left transition hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-emerald-600 last:border-b-0 dark:border-slate-800 dark:hover:bg-slate-800/50"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium">
                                {t(
                                  item.status === 'pending'
                                    ? 'Ожидает подтверждения'
                                    : item.status === 'accepted'
                                      ? 'Принято'
                                      : item.status === 'expired'
                                        ? 'Истекло'
                                        : 'Отозвано',
                                )}
                              </p>
                              <p className="text-xs text-stone-500 dark:text-slate-400">
                                {t('Действует до')}{' '}
                                {new Date(item.expires_at).toLocaleDateString()}
                              </p>
                            </div>
                            <ChevronRight
                              size={16}
                              className="text-stone-400"
                            />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <EmptyState
                        title={t('Приглашений пока нет')}
                        text={t(
                          'Создайте ссылку и отправьте её ученику или родителю самостоятельно.',
                        )}
                      />
                    )}
                  </section>
                  {learner ? (
                    <>
                      <section>
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <h3 className="text-base font-semibold">
                            {t('Учебные материалы')}
                          </h3>
                          <button
                            type="button"
                            className="text-sm font-medium text-emerald-800 hover:underline dark:text-emerald-300"
                            onClick={() => updateParams({ view: 'materials' })}
                          >
                            {t('Все материалы')}
                          </button>
                        </div>
                        {published.length ? (
                          <div className={panel}>
                            {published.slice(0, 5).map(materialRow)}
                          </div>
                        ) : (
                          <EmptyState title={t('Материалов пока нет')} />
                        )}
                      </section>
                      <section>
                        <h3 className="mb-3 text-base font-semibold">
                          {t('Домашние задания')}
                        </h3>
                        {assignments.length ? (
                          <div className={panel}>
                            {assignments.map(assignmentRow)}
                          </div>
                        ) : (
                          <EmptyState
                            title={t('Заданий пока нет.')}
                            text={t(
                              'Найдите материал выше и назначьте его ученику.',
                            )}
                          />
                        )}
                      </section>
                    </>
                  ) : (
                    <EmptyState
                      title={t('Аккаунт не подключён')}
                      text={t(
                        'Карточка и заметки доступны сейчас. Материалы и домашние задания появятся после подтверждения связи.',
                      )}
                      action={
                        !student.archived && student.status === 'local' ? (
                          <button
                            type="button"
                            className={primaryButton}
                            onClick={() => void openInvitation(student)}
                          >
                            {t('Пригласить по ссылке')}
                          </button>
                        ) : undefined
                      }
                    />
                  )}
                </>
              )
            ) : (
              <EmptyState
                title={t('Учеников пока нет.')}
                text={t(
                  'Создайте карточку без аккаунта или пригласите ученика по ссылке.',
                )}
                action={
                  <button
                    type="button"
                    className={primaryButton}
                    onClick={() => setDrawer('choose')}
                  >
                    {t('Добавить ученика')}
                  </button>
                }
              />
            ))}
          {view === 'materials' && (
            <section>
              <div className="mb-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold">{t('Материалы')}</h2>
                  <Link to="/teacher/library" className={quietButton}>{t('Моя библиотека')}</Link>
                </div>
                <p className="mt-1 text-sm text-stone-500 dark:text-slate-400">
                  {learner
                    ? t('Назначьте урок выбранному ученику.')
                    : t(
                        'Выберите подключённого ученика, чтобы назначить урок.',
                      )}
                </p>
              </div>
              <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_auto]">
                <div className="relative">
                  <Search
                    size={16}
                    className="absolute top-1/2 left-3 -translate-y-1/2 text-stone-400"
                  />
                  <input
                    className={`${field} pl-9`}
                    aria-label={t('Поиск материалов')}
                    placeholder={t('Поиск материалов')}
                    value={materialSearch}
                    onChange={(event) => setMaterialSearch(event.target.value)}
                  />
                </div>
                <Select
                  ariaLabel={t('Уровень')}
                  value={level}
                  onValueChange={setLevel}
                  options={[
                    { value: 'all', label: t('Все уровни') },
                    { value: 'A1', label: 'A1' },
                    { value: 'A2', label: 'A2' },
                  ]}
                />
              </div>
              {materials.length ? (
                <div className={panel}>{materials.map(materialRow)}</div>
              ) : (
                <EmptyState title={t('Материалы не найдены')} />
              )}
            </section>
          )}
          {view === 'assignments' && (
            <section>
              <h2 className="mb-4 text-lg font-semibold">
                {t('Домашние задания')}
              </h2>
              {data.assignments.length ? (
                <div className={panel}>
                  {data.assignments.map(assignmentRow)}
                </div>
              ) : (
                <EmptyState
                  title={t('Заданий пока нет.')}
                  text={t('Выберите ученика и назначьте материал из списка.')}
                />
              )}
            </section>
          )}
          {view === 'workspace' && data.reports.length > 0 && (
            <section>
              <h2 className="mb-3 text-base font-semibold">{t('Сообщения')}</h2>
              <div className={panel}>
                {data.reports.map((report) => (
                  <div
                    key={report.id}
                    className="border-b border-stone-100 px-4 py-3 last:border-b-0 dark:border-slate-800"
                  >
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {report.user_name}
                    </p>
                    <p className="mt-1 whitespace-pre-line text-sm">
                      {report.message}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
      {drawer && (
        <Drawer
          title={t(
            drawer === 'choose'
              ? 'Добавить ученика'
              : drawer === 'edit'
                ? 'Редактировать карточку'
                : drawer === 'provision' || drawer === 'create-access'
                  ? 'Выдать доступ ученику'
                  : drawer === 'create-invite'
                    ? 'Пригласить ученика'
                    : 'Создать карточку ученика',
          )}
          onClose={() => setDrawer(null)}
        >
          <Message error={studentAction.problem} />
          {drawer === 'choose' ? (
            <div className="grid gap-3">
              <button
                type="button"
                onClick={() => setDrawer('create')}
                className={
                  panel +
                  ' flex items-start gap-4 p-4 text-left transition hover:border-emerald-400 focus-visible:outline-2 focus-visible:outline-emerald-600'
                }
              >
                <GraduationCap className="mt-0.5 text-emerald-700" size={22} />
                <span>
                  <strong className="block text-sm">
                    {t('Создать карточку без аккаунта')}
                  </strong>
                  <span className="mt-1 block text-sm text-stone-500 dark:text-slate-400">
                    {t('Имя, уровень и заметки доступны только вам.')}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => setDrawer('create-access')}
                className={
                  panel +
                  ' flex items-start gap-4 p-4 text-left transition hover:border-emerald-400 focus-visible:outline-2 focus-visible:outline-emerald-600'
                }
              >
                <KeyRound className="mt-0.5 text-emerald-700" size={22} />
                <span>
                  <strong className="block text-sm">
                    {t('Создать аккаунт и выдать доступ')}
                  </strong>
                  <span className="mt-1 block text-sm text-stone-500 dark:text-slate-400">
                    {t(
                      'Логин и временный пароль. Ученик подтвердит связь при первом входе.',
                    )}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => setDrawer('create-invite')}
                className={
                  panel +
                  ' flex items-start gap-4 p-4 text-left transition hover:border-emerald-400 focus-visible:outline-2 focus-visible:outline-emerald-600'
                }
              >
                <UserRoundPlus className="mt-0.5 text-emerald-700" size={22} />
                <span>
                  <strong className="block text-sm">
                    {t('Пригласить ученика по ссылке')}
                  </strong>
                  <span className="mt-1 block text-sm text-stone-500 dark:text-slate-400">
                    {t(
                      'Создадим карточку и ссылку. Ученик или родитель подтвердит связь.',
                    )}
                  </span>
                </span>
              </button>
            </div>
          ) : drawer === 'provision' || drawer === 'create-access' ? (
            <ProvisionStudentForm
              student={
                drawer === 'provision'
                  ? provisionTarget || student || undefined
                  : undefined
              }
              busy={studentAction.busy}
              onSubmit={(values) => void provisionStudent(values)}
            />
          ) : (
            <StudentForm
              student={drawer === 'edit' ? student || undefined : undefined}
              busy={studentAction.busy}
              onSubmit={(values) => void saveStudent(values)}
            />
          )}
        </Drawer>
      )}
      {invitationModal && (
        <InvitationDialog
          student={invitationModal.student}
          invitation={invitationModal.invitation}
          busy={studentAction.busy}
          error={studentAction.problem}
          onClose={() => setInvitationModal(null)}
          onReissue={reissueInvitation}
          onRevoke={revokeInvitation}
        />
      )}
      {credentials && (
        <StudentCredentialsDialog
          username={credentials.username}
          temporaryPassword={credentials.temporary_password}
          onClose={() => setCredentials(null)}
        />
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
