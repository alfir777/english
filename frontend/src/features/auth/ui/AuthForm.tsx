import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import type { Session, User } from '@/entities/session';
import { mutate } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import { btn, field, Label, Message, PasswordField } from '@/shared/ui';
import { AuthShell } from './AuthShell';
import { RecoveryCodesPanel } from './RecoveryCodesPanel';
import { RoleSelection } from './RoleSelection';

type RegistrationRole = 'adult' | 'parent' | 'teacher';
function registrationRole(value: string | null): RegistrationRole | null {
  return value === 'adult' || value === 'parent' || value === 'teacher'
    ? value
    : null;
}

export function AuthForm({
  session,
  mode,
  refresh,
}: {
  session: Session;
  mode: 'login' | 'register';
  refresh: () => void;
}) {
  const t = useUi();
  const navigate = useNavigate();
  const query = useQueryClient();
  const [searchParams] = useSearchParams();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const role = registrationRole(searchParams.get('role'));
  const invite = searchParams.get('invite');
  const inviteQuery = invite ? `?invite=${encodeURIComponent(invite)}` : '';
  const invitedStudent = mode === 'register' && role === 'adult' && !!invite;

  if (recoveryCodes)
    return (
      <AuthShell
        title={t('Сохраните коды восстановления')}
        description={t('Аккаунт создан и подключён к преподавателю.')}
      >
        <RecoveryCodesPanel
          codes={recoveryCodes}
          onContinue={() => navigate('/dashboard')}
        />
      </AuthShell>
    );
  if (session.user)
    return (
      <Navigate
        to={
          session.user.must_change_password
            ? `/activate-account${inviteQuery}`
            : invite
              ? `/invite/${encodeURIComponent(invite)}`
              : '/dashboard'
        }
        replace
      />
    );
  if (mode === 'register' && !session.signup_open && !invitedStudent)
    return <Navigate to="/" replace />;
  if (mode === 'register' && !role) return <RoleSelection invite={invite} />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const result = await mutate<{
        user: User;
        csrf: string;
        recovery_codes?: string[];
      }>(
        invitedStudent
          ? `/invitations/${encodeURIComponent(invite || '')}/register`
          : mode === 'login'
            ? '/login'
            : '/register',
        session.csrf,
        invitedStudent
          ? {
              name: data.name,
              username: data.username,
              email: data.email,
              password: data.password,
              confirm_connection: data.confirm_connection === 'yes',
            }
          : data,
      );
      query.setQueryData<Session>(['session'], {
        ...session,
        user: result.user,
        csrf: result.csrf,
      });
      if (result.recovery_codes?.length) {
        setRecoveryCodes(result.recovery_codes);
      } else {
        navigate(
          result.user.must_change_password
            ? `/activate-account${inviteQuery}`
            : invitedStudent
              ? '/dashboard'
              : invite
                ? `/invite/${encodeURIComponent(invite)}`
                : '/dashboard',
        );
      }
      refresh();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const roleTitles = {
    adult: t('Начните учиться'),
    parent: t('Кабинет родителя'),
    teacher: t('Кабинет преподавателя'),
  };
  const back =
    mode === 'register' ? (
      <Link
        to={`/register${inviteQuery}`}
        className="mb-7 inline-flex items-center gap-2 text-sm font-semibold text-emerald-800 hover:text-emerald-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600 dark:text-emerald-300"
      >
        <ArrowLeft size={17} aria-hidden="true" />
        {t('Выбрать другую роль')}
      </Link>
    ) : undefined;
  return (
    <AuthShell
      title={
        mode === 'login' ? t('С возвращением!') : role ? roleTitles[role] : ''
      }
      description={
        mode === 'login'
          ? t('Войдите в свой кабинет English JaTu.')
          : t('Заполните данные, чтобы создать аккаунт.')
      }
      back={back}
    >
      <form onSubmit={submit} aria-busy={busy} className="grid gap-5">
        <Message error={error} />
        {mode === 'register' && (
          <>
            <input type="hidden" name="role" value={role || ''} />
            <Label title={t('Ваше имя')}>
              <input
                className={field}
                name="name"
                required
                maxLength={120}
                autoComplete="name"
                placeholder={t('Как к вам обращаться')}
              />
            </Label>
          </>
        )}
        {invitedStudent && (
          <Label title={t('Логин')}>
            <input
              className={field}
              name="username"
              required
              minLength={3}
              maxLength={30}
              pattern="[a-zA-Z0-9_.-]{3,30}"
              autoComplete="username"
              placeholder="student_name"
            />
          </Label>
        )}
        <Label
          title={
            mode === 'login'
              ? t('Email или логин')
              : invitedStudent
                ? t('Email (необязательно)')
                : 'Email'
          }
        >
          <input
            className={field}
            name={mode === 'login' ? 'identifier' : 'email'}
            type={mode === 'login' ? 'text' : 'email'}
            required={!invitedStudent}
            autoComplete={mode === 'login' ? 'username' : 'email'}
            placeholder="name@example.com"
          />
        </Label>
        <div>
          <PasswordField
            label={t('Пароль')}
            name="password"
            required
            minLength={mode === 'register' ? 10 : undefined}
            autoComplete={
              mode === 'login' ? 'current-password' : 'new-password'
            }
            placeholder={
              mode === 'register' ? t('Не менее 10 символов') : undefined
            }
          />
          {mode === 'login' && (
            <Link
              className="mt-2 block text-right text-sm font-semibold text-emerald-800 hover:underline focus-visible:outline-2 focus-visible:outline-emerald-600 dark:text-emerald-300"
              to="/forgot-password"
            >
              {t('Забыли пароль?')}
            </Link>
          )}
        </div>
        {invitedStudent && (
          <label className="flex items-start gap-2 text-sm text-stone-700 dark:text-slate-200">
            <input
              type="checkbox"
              name="confirm_connection"
              value="yes"
              required
              className="mt-1 accent-emerald-700"
            />
            {t(
              'Подтверждаю подключение к преподавателю и передачу ему моего учебного прогресса.',
            )}
          </label>
        )}
        <button
          type="submit"
          className={
            btn +
            ' w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600'
          }
          disabled={busy}
        >
          {busy
            ? t('Подождите…')
            : mode === 'login'
              ? t('Войти')
              : t('Создать аккаунт')}
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </form>
      {(mode === 'register' || session.signup_open) && (
        <p className="mt-7 text-center text-sm text-stone-600 dark:text-slate-300">
          {mode === 'login' ? (
            <>
              {t('Нет аккаунта?')}{' '}
              <Link
                className="font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
                to={`/register${inviteQuery}`}
              >
                {t('Зарегистрироваться')}
              </Link>
            </>
          ) : (
            <>
              {t('Уже учитесь?')}{' '}
              <Link
                className="font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
                to={`/login${inviteQuery}`}
              >
                {t('Войти')}
              </Link>
            </>
          )}
        </p>
      )}
    </AuthShell>
  );
}
