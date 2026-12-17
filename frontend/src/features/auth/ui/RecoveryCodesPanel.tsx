import { Copy, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useUi } from '@/shared/i18n';
import { Message, primaryButton, quietButton } from '@/shared/ui';

export function RecoveryCodesPanel({
  codes,
  onContinue,
}: {
  codes: string[];
  onContinue: () => void;
}) {
  const t = useUi();
  const [acknowledged, setAcknowledged] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  async function copy() {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      setCopied(true);
      setError('');
    } catch {
      setError(t('Не удалось скопировать коды. Сохраните их вручную.'));
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
          <ShieldCheck size={22} />
        </span>
        <div>
          <h2 className="font-semibold">{t('Коды восстановления')}</h2>
          <p className="text-sm text-stone-500 dark:text-slate-400">
            {t('Коды показываются только сейчас.')}
          </p>
        </div>
      </div>
      <p className="text-sm leading-6 text-stone-600 dark:text-slate-300">
        {t(
          'Сохраните коды в безопасном месте. Каждый код можно использовать один раз для восстановления доступа без email.',
        )}
      </p>
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 font-mono text-sm dark:border-slate-700 dark:bg-slate-950 sm:grid-cols-2">
        {codes.map((code) => (
          <code
            key={code}
            className="break-all rounded-md bg-white px-2 py-1.5 dark:bg-slate-800"
          >
            {code}
          </code>
        ))}
      </div>
      <Message
        error={error}
        success={copied ? t('Коды скопированы') : undefined}
      />
      <button type="button" className={quietButton} onClick={() => void copy()}>
        <Copy size={16} />
        {t('Копировать коды')}
      </button>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1 accent-emerald-700"
          checked={acknowledged}
          onChange={(event) => setAcknowledged(event.target.checked)}
        />
        {t('Я сохранил коды восстановления')}
      </label>
      <button
        type="button"
        className={`${primaryButton} w-full`}
        disabled={!acknowledged}
        onClick={onContinue}
      >
        {t('Продолжить')}
      </button>
    </div>
  );
}
