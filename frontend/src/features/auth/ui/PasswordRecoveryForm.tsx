import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Session } from '@/entities/session';
import { type ApiMessage, mutate } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import { btn, field, Label, Message, PasswordField } from '@/shared/ui';
import { AuthShell } from './AuthShell';

export function PasswordRecoveryForm({
  session,
  confirm,
}: {
  session: Session;
  confirm?: boolean;
}) {
  const t = useUi();
  const [searchParams] = useSearchParams();
  const query = useQueryClient();
  const token = searchParams.get('token') || '';
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (confirm && !token)) return;
    setError('');
    setBusy(true);
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const result = await mutate<ApiMessage>(
        confirm ? '/password-reset/confirm' : '/password-reset/request',
        session.csrf,
        confirm ? { token, password: data.password } : { email: data.email },
      );
      if (confirm) await query.invalidateQueries({ queryKey: ['session'] });
      setSent(result.message);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const back = (
    <Link
      to="/login"
      className="mb-7 inline-flex items-center gap-2 text-sm font-semibold text-emerald-800 hover:text-emerald-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600 dark:text-emerald-300"
    >
      <ArrowLeft size={17} aria-hidden="true" />
      {t('К входу')}
    </Link>
  );
  return (
    <AuthShell
      title={confirm ? t('Новый пароль') : t('Восстановление доступа')}
      description={
        confirm
          ? t('Укажите новый пароль для аккаунта.')
          : t(
              'Пришлём ссылку на email, если он связан с аккаунтом. Для ребёнка пароль меняет родитель в своём кабинете.',
            )
      }
      back={back}
    >
      {confirm && !token ? (
        <Message
          error={t(
            'Ссылка для сброса пароля недействительна. Запросите новую.',
          )}
        />
      ) : (
        <form onSubmit={submit} aria-busy={busy} className="grid gap-5">
          <Message error={error} success={sent} />
          {!sent &&
            (confirm ? (
              <PasswordField
                label={t('Новый пароль')}
                name="password"
                minLength={10}
                autoComplete="new-password"
                required
              />
            ) : (
              <Label title="Email">
                <input
                  className={field}
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  placeholder="name@example.com"
                />
              </Label>
            ))}
          {!sent && (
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
                : confirm
                  ? t('Установить пароль')
                  : t('Отправить ссылку')}
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          )}
          {sent && (
            <Link
              to="/login"
              className="text-sm font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
            >
              {t('К входу')}
            </Link>
          )}
        </form>
      )}
      {!confirm && (
        <Link
          to="/recover-with-code"
          className="mt-5 inline-block text-sm font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
        >
          {t('Нет email? Восстановить по коду')}
        </Link>
      )}
    </AuthShell>
  );
}
