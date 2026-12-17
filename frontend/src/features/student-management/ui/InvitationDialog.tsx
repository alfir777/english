import { Check, Clipboard, Clock3, Link2, RotateCw, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  StudentInvitation,
  StudentProfile,
} from '@/entities/student-profile';
import { useLanguage, useUi } from '@/shared/i18n';
import { Message, Pill, primaryButton, quietButton } from '@/shared/ui';

export function InvitationDialog({
  student,
  invitation,
  busy,
  error,
  onClose,
  onReissue,
  onRevoke,
}: {
  student: StudentProfile;
  invitation: StudentInvitation;
  busy: boolean;
  error: string;
  onClose: () => void;
  onReissue: () => Promise<void>;
  onRevoke: () => Promise<void>;
}) {
  const t = useUi();
  const { language } = useLanguage();
  const ref = useRef<HTMLDialogElement>(null);
  const [confirm, setConfirm] = useState<'reissue' | 'revoke' | null>(null);
  const [toast, setToast] = useState('');
  const [copyError, setCopyError] = useState('');
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const expired = new Date(invitation.expires_at).getTime() <= Date.now();
  const active = invitation.status === 'pending' && !expired;
  const link = `${window.location.origin}/invite/${invitation.token}`;
  const status = active
    ? t('Приглашение активно')
    : invitation.status === 'accepted'
      ? t('Приглашение использовано')
      : invitation.status === 'expired' || expired
        ? t('Приглашение истекло')
        : t('Приглашение отозвано');

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopyError('');
      setToast(t('Ссылка скопирована'));
    } catch {
      setCopyError(
        t('Не удалось скопировать ссылку. Проверьте доступ к буферу обмена.'),
      );
    }
  }

  async function confirmAction() {
    if (confirm === 'reissue') await onReissue();
    if (confirm === 'revoke') await onRevoke();
    setConfirm(null);
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="student-invitation-title"
      className="m-auto w-[calc(100%-2rem)] max-w-2xl rounded-2xl border border-stone-200 bg-white p-0 text-stone-900 shadow-2xl backdrop:bg-slate-950/60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
    >
      <div className="flex items-start justify-between gap-3 px-5 pt-5 sm:px-6">
        <h2 id="student-invitation-title" className="text-lg font-semibold">
          {t('Пригласить ученика')}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('Закрыть')}
          className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:hover:bg-slate-800"
        >
          <X size={19} />
        </button>
      </div>
      <div className="space-y-5 px-5 pb-6 pt-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
            <Link2 size={20} />
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold" title={student.name}>
              {student.name}
            </p>
            <p className="text-sm text-stone-500 dark:text-slate-400">
              {student.level}
            </p>
          </div>
        </div>
        <p className="text-sm leading-6 text-stone-600 dark:text-slate-300">
          {t(
            'Отправьте ученику или его родителю ссылку для подключения к вашему кабинету.',
          )}
        </p>
        <Message error={error || copyError} />
        {active && (
          <div>
            <label
              htmlFor="student-invitation-link"
              className="mb-2 block text-sm font-medium"
            >
              {t('Ссылка-приглашение')}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="student-invitation-link"
                className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                value={link}
                readOnly
                onFocus={(event) => event.currentTarget.select()}
              />
              <button
                type="button"
                className={primaryButton}
                onClick={() => void copy()}
              >
                <Clipboard size={16} />
                {t('Копировать')}
              </button>
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-4 dark:border-slate-800">
          <Pill tone={active ? 'green' : 'gray'}>{status}</Pill>
          <span className="inline-flex items-center gap-1.5 text-xs text-stone-500 dark:text-slate-400">
            <Clock3 size={14} />
            {t('Действует до')}{' '}
            {new Date(invitation.expires_at).toLocaleString(
              language === 'ru' ? 'ru-RU' : 'en-US',
            )}
          </span>
        </div>
        {confirm && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-900 dark:bg-amber-950/30">
            <p>
              {confirm === 'reissue'
                ? t('Старая ссылка перестанет работать. Создать новую?')
                : t('По этой ссылке больше нельзя будет подключиться.')}
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                className={primaryButton}
                disabled={busy}
                onClick={() => void confirmAction()}
              >
                {busy ? t('Подождите…') : t('Подтвердить')}
              </button>
              <button
                type="button"
                className={quietButton}
                disabled={busy}
                onClick={() => setConfirm(null)}
              >
                {t('Отмена')}
              </button>
            </div>
          </div>
        )}
        {!confirm && (
          <div className="flex flex-wrap justify-between gap-2">
            <button
              type="button"
              className={quietButton}
              disabled={
                busy ||
                student.archived ||
                student.status === 'connected' ||
                student.status === 'pending_activation'
              }
              onClick={() => setConfirm('reissue')}
            >
              <RotateCw size={15} />
              {t('Перевыпустить ссылку')}
            </button>
            {active && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirm('revoke')}
                className="rounded-lg px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-rose-600 dark:text-rose-400 dark:hover:bg-rose-950/40"
              >
                {t('Отозвать приглашение')}
              </button>
            )}
          </div>
        )}
      </div>
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-lg bg-stone-900 px-4 py-2.5 text-sm font-medium text-white shadow-xl dark:bg-emerald-700"
        >
          <Check size={16} />
          {toast}
        </div>
      )}
    </dialog>
  );
}
