import { useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { Session, User } from '@/entities/session';
import { AuthShell, RecoveryCodesPanel } from '@/features/auth';
import { api, mutate } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import {
  field,
  Label,
  Loading,
  Message,
  PasswordField,
  primaryButton,
} from '@/shared/ui';

type Context = {
  profile_id: number;
  student_name: string;
  teacher_name: string;
};
type Result = { user: User; csrf: string; recovery_codes: string[] };

export function ActivateAccountPage({ session }: { session: Session }) {
  const t = useUi();
  const query = useQueryClient();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const invite = params.get('invite');
  const destination = invite
    ? `/invite/${encodeURIComponent(invite)}`
    : '/dashboard';
  const context = useQuery({
    queryKey: ['account-activation'],
    queryFn: () => api<Context>('/account/activation'),
    enabled: !session.user || session.user.must_change_password,
  });
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState<Result | null>(null);

  function finish(result: Result) {
    query.setQueryData<Session>(['session'], {
      ...session,
      user: result.user,
      csrf: result.csrf,
    });
    navigate(destination, { replace: true });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem('');
    const form = new FormData(event.currentTarget);
    if (form.get('password') !== form.get('password_confirmation')) {
      setProblem(t('Пароли не совпадают'));
      setBusy(false);
      return;
    }
    try {
      const result = await mutate<Result>('/account/activate', session.csrf, {
        password: String(form.get('password') || ''),
        confirm_connection: form.get('confirm_connection') === 'yes',
      });
      if (result.recovery_codes.length) setCompleted(result);
      else finish(result);
    } catch (cause) {
      setProblem((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (completed)
    return (
      <AuthShell
        title={t('Сохраните коды восстановления')}
        description={t('Доступ к платформе активирован.')}
      >
        <RecoveryCodesPanel
          codes={completed.recovery_codes}
          onContinue={() => finish(completed)}
        />
      </AuthShell>
    );
  if (context.isLoading) return <Loading />;
  if (context.error || !context.data)
    return (
      <Message
        error={context.error?.message || t('Не получилось открыть страницу')}
      />
    );

  return (
    <AuthShell
      title={t('Активируйте аккаунт')}
      description={t(
        'Смените временный пароль и подтвердите связь с преподавателем.',
      )}
    >
      <div className="mb-6 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-950">
        <p className="text-stone-500 dark:text-slate-400">
          {t('Преподаватель')}
        </p>
        <p className="font-semibold">{context.data.teacher_name}</p>
        <p className="mt-3 text-stone-500 dark:text-slate-400">
          {t('Карточка ученика')}
        </p>
        <p className="font-semibold">{context.data.student_name}</p>
      </div>
      <form
        onSubmit={(event) => void submit(event)}
        className="grid gap-5"
        aria-busy={busy}
      >
        <Message error={problem} />
        <PasswordField
          label={t('Новый пароль')}
          name="password"
          required
          minLength={10}
          autoComplete="new-password"
        />
        <Label title={t('Повторите пароль')}>
          <input
            name="password_confirmation"
            type="password"
            required
            minLength={10}
            className={field}
          />
        </Label>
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
        <button
          type="submit"
          className={`${primaryButton} w-full`}
          disabled={busy}
        >
          {busy ? t('Подождите…') : t('Сменить пароль и подключиться')}
        </button>
      </form>
    </AuthShell>
  );
}
