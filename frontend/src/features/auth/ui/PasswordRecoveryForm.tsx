import { useUi } from '@/shared/i18n';
import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { mutate, type ApiMessage } from '@/shared/api';
import { Message, Label } from '@/shared/ui';
import { btn, card, field } from '@/shared/ui';
import type { Session } from '@/entities/session';

export function PasswordRecoveryForm({
  session,
  confirm,
}: {
  session: Session;
  confirm?: boolean;
}) {
  const t = useUi();
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');
  const query = useQueryClient();
  const token = new URLSearchParams(window.location.search).get('token') || '';
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const result = await mutate<ApiMessage>(
        confirm ? '/password-reset/confirm' : '/password-reset/request',
        session.csrf,
        confirm ? { token, password: data.password } : { email: data.email },
      );
      if (confirm) query.invalidateQueries({ queryKey: ['session'] });
      setSent(result.message);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <div className="mx-auto max-w-md px-5 py-16">
      <h1 className="text-3xl font-bold text-emerald-950 dark:text-emerald-100">
        {confirm ? t('Новый пароль') : t('Восстановление доступа')}
      </h1>
      <p className="mt-3 text-sm text-stone-600 dark:text-slate-300">
        {confirm
          ? t('Укажите новый пароль для аккаунта.')
          : t(
              'Пришлём ссылку на email, если он связан с аккаунтом. Для ребёнка пароль меняет родитель в своём кабинете.',
            )}
      </p>
      <form onSubmit={submit} className={`${card} mt-7 grid gap-5`}>
        <Message error={error} success={sent} />
        {!sent &&
          (confirm ? (
            <Label title={t('Новый пароль')}>
              <input
                className={field}
                type="password"
                name="password"
                minLength={10}
                required
              />
            </Label>
          ) : (
            <Label title="Email">
              <input className={field} type="email" name="email" required />
            </Label>
          ))}
        {!sent && (
          <button type="submit" className={btn} disabled={confirm && !token}>
            {confirm ? t('Установить пароль') : t('Отправить ссылку')}
          </button>
        )}
      </form>
      <Link
        to="/login"
        className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300"
      >
        <ArrowLeft size={16} /> {t('К входу')}
      </Link>
    </div>
  );
}
