import { useId, useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useUi } from '@/shared/i18n';
import { field } from './styles';

export function PasswordField({
  label,
  id: providedId,
  className,
  ...props
}: { label: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const t = useUi();
  const generatedId = useId();
  const id = providedId || generatedId;
  const [visible, setVisible] = useState(false);
  return (
    <div className="grid gap-2 text-sm font-medium text-stone-700 dark:text-slate-200">
      <label htmlFor={id}>{label}</label>
      <div className="relative">
        <input
          {...props}
          id={id}
          type={visible ? 'text' : 'password'}
          className={`${field} pr-13 ${className || ''}`}
        />
        <button
          type="button"
          aria-label={t(visible ? 'Скрыть пароль' : 'Показать пароль')}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
          className="absolute inset-y-0 right-2 grid w-10 place-items-center rounded-lg text-stone-500 transition hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:text-slate-400 dark:hover:text-emerald-300"
        >
          {visible ? (
            <EyeOff size={18} aria-hidden="true" />
          ) : (
            <Eye size={18} aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}
