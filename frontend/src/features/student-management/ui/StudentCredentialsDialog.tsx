import { Check, Copy, KeyRound, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useUi } from '@/shared/i18n';
import { Message, primaryButton, quietButton } from '@/shared/ui';

export function StudentCredentialsDialog({
  username,
  temporaryPassword,
  onClose,
}: {
  username: string;
  temporaryPassword: string;
  onClose: () => void;
}) {
  const t = useUi();
  const ref = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${username}\n${temporaryPassword}`);
      setCopied(true);
      setError('');
    } catch {
      setError(t('Не удалось скопировать данные. Сохраните их вручную.'));
    }
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="student-credentials-title"
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-stone-200 bg-white p-6 text-stone-900 shadow-2xl backdrop:bg-slate-950/60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-11 place-items-center rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
          <KeyRound size={21} />
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('Закрыть')}
          className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:hover:bg-slate-800"
        >
          <X size={19} />
        </button>
      </div>
      <h2 id="student-credentials-title" className="mt-4 text-xl font-semibold">
        {t('Доступ ученика готов')}
      </h2>
      <p className="mt-2 text-sm leading-6 text-stone-600 dark:text-slate-300">
        {t(
          'Передайте ученику логин и временный пароль безопасным способом. Пароль показывается только сейчас.',
        )}
      </p>
      <dl className="mt-5 divide-y divide-stone-200 rounded-xl border border-stone-200 bg-stone-50 px-4 dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-950">
        <div className="py-3">
          <dt className="text-xs text-stone-500 dark:text-slate-400">
            {t('Логин')}
          </dt>
          <dd className="mt-1 break-all font-mono text-sm font-semibold">
            {username}
          </dd>
        </div>
        <div className="py-3">
          <dt className="text-xs text-stone-500 dark:text-slate-400">
            {t('Временный пароль')}
          </dt>
          <dd className="mt-1 break-all font-mono text-sm font-semibold">
            {temporaryPassword}
          </dd>
        </div>
      </dl>
      <div className="mt-4">
        <Message
          error={error}
          success={copied ? t('Данные скопированы') : undefined}
        />
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          className={primaryButton}
          onClick={() => void copy()}
        >
          <Copy size={16} />
          {t('Копировать данные')}
        </button>
        <button type="button" className={quietButton} onClick={onClose}>
          {t('Готово')}
        </button>
      </div>
      {copied && (
        <span className="sr-only" role="status">
          <Check size={1} />
          {t('Данные скопированы')}
        </span>
      )}
    </dialog>
  );
}
