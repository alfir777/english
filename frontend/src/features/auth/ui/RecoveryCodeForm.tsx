import { type FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Session } from '@/entities/session';
import { mutate } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import {
  field,
  Label,
  Message,
  PasswordField,
  primaryButton,
} from '@/shared/ui';
import { AuthShell } from './AuthShell';

export function RecoveryCodeForm({ session }: { session: Session }) {
  const t = useUi();
  const [problem, setProblem] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    if (form.get('password') !== form.get('password_confirmation')) {
      setProblem(t('Пароли не совпадают'));
      return;
    }
    setBusy(true);
    setProblem('');
    try {
      const result = await mutate<{ message: string }>(
        '/password-reset/code',
        session.csrf,
        {
          username: String(form.get('username') || ''),
          code: String(form.get('code') || ''),
          password: String(form.get('password') || ''),
        },
      );
      setSuccess(result.message);
    } catch (cause) {
      setProblem((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title={t('Восстановление по коду')}
      description={t(
        'Используйте один из сохранённых одноразовых кодов, если у аккаунта нет email.',
      )}
    >
      <Message error={problem} success={success} />
      {success ? (
        <Link to="/login" className={`${primaryButton} mt-5 w-full`}>
          {t('К входу')}
        </Link>
      ) : (
        <form
          onSubmit={(event) => void submit(event)}
          className="mt-5 grid gap-4"
        >
          <Label title={t('Логин')}>
            <input
              className={field}
              name="username"
              required
              autoComplete="username"
            />
          </Label>
          <Label title={t('Код восстановления')}>
            <input className={field} name="code" required autoComplete="off" />
          </Label>
          <PasswordField
            label={t('Новый пароль')}
            name="password"
            required
            minLength={10}
            autoComplete="new-password"
          />
          <PasswordField
            label={t('Повторите пароль')}
            name="password_confirmation"
            required
            minLength={10}
            autoComplete="new-password"
          />
          <button
            type="submit"
            className={`${primaryButton} w-full`}
            disabled={busy}
          >
            {busy ? t('Подождите…') : t('Установить пароль')}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
