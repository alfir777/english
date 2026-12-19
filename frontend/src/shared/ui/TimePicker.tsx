import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Clock3 } from 'lucide-react';
import { useUi } from '@/shared/i18n';
import { isValidTime } from '@/shared/lib/time';
import { compactField } from './styles';
import { AnchoredPopover } from './AnchoredPopover';

export { isValidTime } from '@/shared/lib/time';

function nearestOptionIndex(value: string, step: 15 | 30): number {
  if (!isValidTime(value)) return 0;
  const [hours, minutes] = value.split(':').map(Number);
  return Math.round((hours * 60 + minutes) / step) % (1440 / step);
}

export function TimePicker({
  value,
  onValueChange,
  ariaLabel,
  step = 30,
  required = false,
  disabled = false,
  className = '',
}: {
  value: string;
  onValueChange: (value: string) => void;
  ariaLabel: string;
  step?: 15 | 30;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const t = useUi();
  const id = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const optionValues = useMemo(
    () =>
      Array.from({ length: 1440 / step }, (_, index) => {
        const minutes = index * step;
        return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
      }),
    [step],
  );
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const index = nearestOptionIndex(value, step);
    setActiveIndex(index);
    requestAnimationFrame(() => {
      document.getElementById(`${id}-option-${index}`)?.focus();
    });
  }, [id, open, step, value]);

  function show() {
    if (disabled) return;
    setActiveIndex(nearestOptionIndex(value, step));
    setOpen(true);
  }

  function moveActive(direction: number) {
    setActiveIndex((current) => {
      const next =
        (current + direction + optionValues.length) % optionValues.length;
      requestAnimationFrame(() => {
        document.getElementById(`${id}-option-${next}`)?.focus();
      });
      return next;
    });
  }

  const invalid = value.length > 0 && !isValidTime(value);
  const errorId = `${id}-time-error`;
  return (
    <div ref={anchorRef} className={`relative min-w-0 ${className}`}>
      <div className="flex min-w-0 items-center gap-1.5">
        <input
          type="text"
          autoComplete="off"
          value={value}
          required={required}
          pattern="(?:[01]\d|2[0-3]):[0-5]\d"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          placeholder="HH:mm"
          maxLength={5}
          className={`${compactField} min-w-0 flex-1 tabular-nums ${invalid ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/15' : ''}`}
          onChange={(event) => onValueChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              show();
            }
          }}
        />
        <button
          type="button"
          aria-label={t('Выбрать время')}
          aria-expanded={open}
          disabled={disabled}
          onClick={() => (open ? close() : show())}
          className="grid size-9 shrink-0 place-items-center rounded-lg text-emerald-800 transition hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:opacity-50 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
        >
          <Clock3 size={16} />
        </button>
      </div>
      {invalid && (
        <span
          id={errorId}
          role="alert"
          className="mt-1 block text-xs text-rose-700 dark:text-rose-300"
        >
          {t('Введите время в формате HH:mm.')}
        </span>
      )}
      <AnchoredPopover
        anchorRef={anchorRef}
        open={open}
        onClose={close}
        width={288}
        height={320}
        label={t('Выберите время')}
        className="p-2"
      >
        <div className="mb-2 px-1 text-xs font-medium text-stone-500 dark:text-slate-400">
          {t('Выберите время')}
        </div>
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="grid grid-cols-3 gap-1.5"
          onKeyDown={(event) => {
            if (event.key === 'ArrowRight') {
              event.preventDefault();
              moveActive(1);
            } else if (event.key === 'ArrowLeft') {
              event.preventDefault();
              moveActive(-1);
            } else if (event.key === 'ArrowDown') {
              event.preventDefault();
              moveActive(3);
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              moveActive(-3);
            } else if (event.key === 'Home' || event.key === 'End') {
              event.preventDefault();
              const index = event.key === 'Home' ? 0 : optionValues.length - 1;
              setActiveIndex(index);
              anchorRef.current
                ?.querySelector<HTMLElement>(`[data-time-index="${index}"]`)
                ?.focus();
            }
          }}
        >
          {optionValues.map((time, index) => (
            <button
              key={time}
              id={`${id}-option-${index}`}
              type="button"
              role="option"
              aria-selected={value === time}
              data-time-index={index}
              tabIndex={activeIndex === index ? 0 : -1}
              onFocus={() => setActiveIndex(index)}
              onClick={() => {
                onValueChange(time);
                close();
                anchorRef.current?.querySelector('input')?.focus();
              }}
              className={`min-h-9 rounded-lg px-2 text-sm font-medium tabular-nums transition focus-visible:outline-2 focus-visible:outline-emerald-600 ${value === time ? 'bg-emerald-700 text-white dark:bg-emerald-500 dark:text-slate-950' : 'bg-stone-50 text-stone-700 hover:bg-emerald-50 hover:text-emerald-900 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-emerald-950/50'}`}
            >
              {time}
            </button>
          ))}
        </div>
        <p className="mt-2 border-t border-stone-100 px-1 pt-2 text-xs text-stone-500 dark:border-slate-800 dark:text-slate-400">
          {t('Можно ввести время вручную в формате HH:mm.')}
        </p>
      </AnchoredPopover>
    </div>
  );
}
