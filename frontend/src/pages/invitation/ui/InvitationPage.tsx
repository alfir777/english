import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Clock3, UserRoundPlus, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Session } from '@/entities/session';
import { useStudentAction } from '@/features/student-management';
import { api } from '@/shared/api';
import { useLanguage, useUi } from '@/shared/i18n';
import {
  ErrorView,
  field,
  Loading,
  Message,
  Pill,
  primaryButton,
  quietButton,
} from '@/shared/ui';

type Preview = {
  teacher_name: string;
  student_name: string;
  level: string;
  expires_at: string;
  status: 'pending' | 'expired' | 'revoked' | 'accepted';
};
type Child = { id: number; name: string };

export function InvitationPage({ session }: { session: Session }) {
  const t = useUi();
  const { language } = useLanguage();
  const { token = '' } = useParams();
  const preview = useQuery({
    queryKey: ['invitation', token],
    queryFn: () => api<Preview>(`/invitations/${token}`),
    enabled: !!token,
  });
  const children = useQuery({
    queryKey: ['parent'],
    queryFn: () => api<{ children: Child[] }>('/parent'),
    enabled: session.user?.role === 'parent',
  });
  const action = useStudentAction(session);
  const [childId, setChildId] = useState('');
  const [accepted, setAccepted] = useState(false);
  const inviteQuery = `invite=${encodeURIComponent(token)}`;

  async function accept() {
    const result = await action.run(`/invitations/${token}/accept`, {
      child_id: session.user?.role === 'parent' ? Number(childId) : null,
    });
    if (result) setAccepted(true);
    else await preview.refetch();
  }

  if (preview.isLoading) return <Loading />;
  if (preview.error || !preview.data)
    return <ErrorView message={preview.error?.message} />;
  const invitation = preview.data;
  const status = accepted ? 'accepted' : invitation.status;
  const closed = status !== 'pending';
  const title = accepted
    ? t('Связь подтверждена')
    : status === 'accepted'
      ? t('Приглашение уже использовано')
      : status === 'revoked'
        ? t('Приглашение отозвано')
        : status === 'expired'
          ? t('Срок приглашения истёк')
          : t('Вас пригласили на занятия!');
  const explanation = accepted
    ? t('Теперь преподаватель сможет назначать вам уроки и видеть ответы.')
    : status === 'accepted'
      ? t(
          'Эта ссылка уже была использована. Если вы подключены, откройте кабинет.',
        )
      : status === 'revoked'
        ? t(
            'Преподаватель отозвал эту ссылку. Попросите у него новое приглашение.',
          )
        : status === 'expired'
          ? t(
              'Срок действия ссылки закончился. Попросите у преподавателя новую.',
            )
          : t('Подключитесь к своему преподавателю в English JaTu.');

  return (
    <section className="mx-auto max-w-2xl px-5 py-10 sm:py-16">
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="px-6 pt-7 pb-6 sm:px-8">
          <div className="text-center">
            <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-emerald-100 text-emerald-800 dark:bg-emerald-100 dark:text-emerald-800">
              <UserRoundPlus size={25} aria-hidden="true" />
            </span>
            <h1 className="mt-4 text-2xl font-semibold tracking-tight text-emerald-950 dark:text-white sm:text-3xl">
              {title}
            </h1>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-stone-600 dark:text-slate-300">
              {explanation}
            </p>
          </div>
          <div className="mt-6 rounded-xl border border-stone-200 bg-stone-50/70 px-4 py-4 dark:border-slate-800 dark:bg-slate-950">
            <p className="text-xs font-medium text-stone-500 dark:text-slate-400">
              {t('Преподаватель')}
            </p>
            <p className="mt-1 font-semibold">{invitation.teacher_name}</p>
            <div className="mt-5 flex items-center justify-between gap-3 border-t border-stone-200 pt-4 text-sm dark:border-slate-800">
              <strong
                className="min-w-0 truncate"
                title={invitation.student_name}
              >
                {invitation.student_name}
              </strong>
              <Pill tone="gray">{invitation.level}</Pill>
            </div>
          </div>
          {!closed && (
            <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-stone-500 dark:text-slate-400">
              <Clock3 size={14} />
              {t('Действует до')}{' '}
              {new Date(invitation.expires_at).toLocaleString(
                language === 'ru' ? 'ru-RU' : 'en-US',
              )}
            </p>
          )}
          <div className="mt-5">
            <Message error={action.problem} />
          </div>
          {closed ? (
            <Link
              to={session.user ? '/dashboard' : '/'}
              className={`${primaryButton} mt-5 w-full`}
            >
              {session.user ? t('Открыть кабинет') : t('На главную')}{' '}
              <ArrowRight size={16} />
            </Link>
          ) : !session.user ? (
            <div className="mt-5 grid gap-3">
              {session.signup_open && (
                <div className="rounded-xl border border-stone-200 p-4 dark:border-slate-700">
                  <h2 className="text-sm font-semibold">
                    {t('Впервые на платформе?')}
                  </h2>
                  <p className="mt-2 text-sm text-stone-600 dark:text-slate-300">
                    {t('Создайте аккаунт и подключитесь к преподавателю.')}
                  </p>
                  <Link
                    to={`/register?role=adult&${inviteQuery}`}
                    className={`${primaryButton} mt-3 w-full py-3`}
                  >
                    {t('Создать аккаунт ученика')}
                  </Link>
                </div>
              )}
              <div className="rounded-xl border border-stone-200 p-4 dark:border-slate-700">
                <h2 className="text-sm font-semibold">
                  {t('Уже есть аккаунт?')}
                </h2>
                <Link
                  to={`/login?${inviteQuery}`}
                  className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-emerald-800 hover:underline focus-visible:outline-2 focus-visible:outline-emerald-600 dark:text-emerald-300"
                >
                  {t('Войти и принять приглашение')} <ArrowRight size={16} />
                </Link>
              </div>
              {session.signup_open && (
                <div className="rounded-xl border border-stone-200 p-4 dark:border-slate-700">
                  <h2 className="text-sm font-semibold">
                    {t('Вы родитель ученика?')}
                  </h2>
                  <p className="mt-2 text-sm text-stone-600 dark:text-slate-300">
                    {t('Подключите профиль своего ребёнка.')}
                  </p>
                  <Link
                    to={`/register?role=parent&${inviteQuery}`}
                    className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-emerald-800 hover:underline focus-visible:outline-2 focus-visible:outline-emerald-600 dark:text-emerald-300"
                  >
                    {t('Продолжить как родитель')} <ArrowRight size={16} />
                  </Link>
                </div>
              )}
            </div>
          ) : session.user.role === 'adult' ? (
            <div className="mt-5">
              <p className="mb-4 text-sm text-stone-600 dark:text-slate-300">
                {t(
                  'Подтвердите связь от своего имени. Преподаватель увидит ваш прогресс и ответы по назначенным урокам.',
                )}
              </p>
              <button
                type="button"
                className={`${primaryButton} w-full py-3`}
                onClick={() => void accept()}
                disabled={action.busy}
              >
                {action.busy ? t('Подождите…') : t('Подтвердить связь')}
              </button>
            </div>
          ) : session.user.role === 'parent' ? (
            <div className="mt-5">
              <p className="mb-4 text-sm text-stone-600 dark:text-slate-300">
                {t('Выберите ребёнка и подтвердите связь от его имени.')}
              </p>
              {children.isLoading ? (
                <Loading />
              ) : children.error ? (
                <Message error={children.error.message} />
              ) : children.data?.children.length ? (
                <div className="grid gap-3">
                  <label htmlFor="invite-child" className="text-sm font-medium">
                    {t('Ребёнок')}
                  </label>
                  <select
                    id="invite-child"
                    className={field}
                    value={childId}
                    onChange={(event) => setChildId(event.target.value)}
                  >
                    <option value="">{t('Выберите ребёнка')}</option>
                    {children.data.children.map((child) => (
                      <option value={child.id} key={child.id}>
                        {child.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className={`${primaryButton} w-full`}
                    onClick={() => void accept()}
                    disabled={!childId || action.busy}
                  >
                    {action.busy ? t('Подождите…') : t('Подтвердить связь')}
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-stone-300 p-4 dark:border-slate-700">
                  <p className="text-sm">
                    {t('Сначала создайте профиль ребёнка в кабинете родителя.')}
                  </p>
                  <Link
                    to={`/dashboard?${inviteQuery}`}
                    className={`${quietButton} mt-4`}
                  >
                    <UsersRound size={16} />
                    {t('Добавить ребёнка')}
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <p className="mt-5 text-sm text-stone-600 dark:text-slate-300">
              {t('Войти по приглашению может взрослый ученик или родитель.')}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
