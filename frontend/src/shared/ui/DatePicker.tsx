import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage, useUi } from '@/shared/i18n';
import { AnchoredPopover } from './AnchoredPopover';
import { field } from './styles';

function parseDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(year, month - 1, day, 12);
  return parsed.getFullYear() === year &&
    parsed.getMonth() === month - 1 &&
    parsed.getDate() === day
    ? parsed
    : null;
}

function dateValue(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function addDays(date: Date, amount: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

export function DatePicker({
  value,
  onValueChange,
  ariaLabel,
  min,
  required = false,
  disabled = false,
  name,
  className = '',
}: {
  value: string;
  onValueChange: (value: string) => void;
  ariaLabel: string;
  min?: string;
  required?: boolean;
  disabled?: boolean;
  name?: string;
  className?: string;
}) {
  const t = useUi();
  const { language } = useLanguage();
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const selected = parseDate(value);
  const minimum = parseDate(min || '');
  const [viewMonth, setViewMonth] = useState(() => {
    const current = selected || minimum || new Date();
    return new Date(current.getFullYear(), current.getMonth(), 1, 12);
  });
  const [focusedDate, setFocusedDate] = useState(
    value || dateValue(new Date()),
  );
  const close = useCallback(() => setOpen(false), []);
  const locale = language === 'ru' ? 'ru-RU' : 'en-US';

  useEffect(() => {
    const parsed = parseDate(value);
    if (!parsed) return;
    setViewMonth(new Date(parsed.getFullYear(), parsed.getMonth(), 1, 12));
    setFocusedDate(value);
  }, [value]);

  useEffect(() => {
    if (!required || value) return;
    const form = triggerRef.current?.closest('form');
    if (!form) return;
    const validate = (event: Event) => {
      setInvalid(true);
      event.preventDefault();
      triggerRef.current?.focus();
    };
    form.addEventListener('submit', validate, true);
    return () => form.removeEventListener('submit', validate, true);
  }, [required, value]);

  const monthLabel = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
  }).format(viewMonth);
  const days = useMemo(() => {
    const first = new Date(
      viewMonth.getFullYear(),
      viewMonth.getMonth(),
      1,
      12,
    );
    const mondayOffset = (first.getDay() + 6) % 7;
    const start = addDays(first, -mondayOffset);
    return Array.from({ length: 42 }, (_, index) => addDays(start, index));
  }, [viewMonth]);
  const weekdayLabels = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => {
        const monday = new Date(2024, 0, 1 + index, 12);
        return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(
          monday,
        );
      }),
    [locale],
  );

  useEffect(() => {
    if (!open) return;
    const target =
      parseDate(focusedDate) ||
      parseDate(value) ||
      parseDate(min || '') ||
      new Date();
    requestAnimationFrame(() =>
      document.getElementById(`${id}-day-${dateValue(target)}`)?.focus(),
    );
  }, [focusedDate, id, min, open, value]);

  function show() {
    if (disabled) return;
    const focus = selected || minimum || new Date();
    setFocusedDate(dateValue(focus));
    setViewMonth(new Date(focus.getFullYear(), focus.getMonth(), 1, 12));
    setInvalid(false);
    setOpen(true);
  }

  function navigateMonth(amount: number) {
    const next = new Date(
      viewMonth.getFullYear(),
      viewMonth.getMonth() + amount,
      1,
      12,
    );
    setViewMonth(next);
    setFocusedDate(dateValue(next));
  }

  function choose(date: Date) {
    const next = dateValue(date);
    if (min && next < min) return;
    onValueChange(next);
    setInvalid(false);
    close();
    triggerRef.current?.focus();
  }

  function focusBy(date: Date) {
    const next = dateValue(date);
    setFocusedDate(next);
    if (
      date.getMonth() !== viewMonth.getMonth() ||
      date.getFullYear() !== viewMonth.getFullYear()
    ) {
      setViewMonth(new Date(date.getFullYear(), date.getMonth(), 1, 12));
    }
  }

  return (
    <div className={`min-w-0 ${className}`}>
      {name && <input type="hidden" name={name} value={value} />}
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        onClick={() => (open ? close() : show())}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            show();
          }
        }}
        className={`${field} flex min-h-10 items-center justify-between gap-3 text-left ${invalid ? 'border-rose-500 focus:ring-rose-200' : ''} disabled:cursor-not-allowed disabled:opacity-50`}
      >
        <span className={selected ? '' : 'text-stone-400 dark:text-slate-500'}>
          {selected
            ? new Intl.DateTimeFormat(locale, {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              }).format(selected)
            : t('Выберите дату')}
        </span>
        <CalendarDays
          size={16}
          className="shrink-0 text-stone-500 dark:text-slate-400"
        />
      </button>
      {invalid && (
        <span
          role="alert"
          className="mt-1 block text-xs text-rose-700 dark:text-rose-300"
        >
          {t('Выберите дату.')}
        </span>
      )}
      <AnchoredPopover
        anchorRef={triggerRef}
        open={open}
        onClose={close}
        width={312}
        height={350}
        label={ariaLabel}
      >
        <div className="flex items-center justify-between gap-2 px-1 pb-2">
          <button
            type="button"
            aria-label={t('Предыдущий месяц')}
            onClick={() => navigateMonth(-1)}
            className="grid size-8 place-items-center rounded-lg text-stone-600 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ChevronLeft size={17} />
          </button>
          <h2 className="text-sm font-semibold capitalize">{monthLabel}</h2>
          <button
            type="button"
            aria-label={t('Следующий месяц')}
            onClick={() => navigateMonth(1)}
            className="grid size-8 place-items-center rounded-lg text-stone-600 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ChevronRight size={17} />
          </button>
        </div>
        <fieldset
          aria-label={monthLabel}
          className="grid grid-cols-7 gap-1 text-center"
        >
          <legend className="sr-only">{monthLabel}</legend>
          {weekdayLabels.map((label) => (
            <span
              key={label}
              aria-hidden="true"
              className="py-1 text-[11px] font-medium text-stone-500 dark:text-slate-400"
            >
              {label}
            </span>
          ))}
          {days.map((day) => {
            const key = dateValue(day);
            const outsideMonth = day.getMonth() !== viewMonth.getMonth();
            const disabledDate = !!min && key < min;
            const today = key === dateValue(new Date());
            const isSelected = key === value;
            return (
              <button
                key={key}
                id={`${id}-day-${key}`}
                type="button"
                aria-label={new Intl.DateTimeFormat(locale, {
                  dateStyle: 'full',
                }).format(day)}
                aria-pressed={isSelected}
                tabIndex={focusedDate === key ? 0 : -1}
                disabled={disabledDate}
                onClick={() => choose(day)}
                onKeyDown={(event) => {
                  const offsets: Record<string, number> = {
                    ArrowLeft: -1,
                    ArrowRight: 1,
                    ArrowUp: -7,
                    ArrowDown: 7,
                  };
                  if (offsets[event.key]) {
                    event.preventDefault();
                    focusBy(addDays(day, offsets[event.key]));
                  } else if (
                    event.key === 'PageUp' ||
                    event.key === 'PageDown'
                  ) {
                    event.preventDefault();
                    const next = new Date(
                      day.getFullYear(),
                      day.getMonth() + (event.key === 'PageUp' ? -1 : 1),
                      day.getDate(),
                      12,
                    );
                    focusBy(next);
                  }
                }}
                className={`aspect-square rounded-lg text-sm tabular-nums transition focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-30 ${isSelected ? 'bg-emerald-700 font-semibold text-white dark:bg-emerald-500 dark:text-slate-950' : today ? 'border border-emerald-600 font-semibold text-emerald-800 dark:text-emerald-300' : outsideMonth ? 'text-stone-400 hover:bg-stone-100 dark:text-slate-600 dark:hover:bg-slate-800' : 'text-stone-800 hover:bg-emerald-50 dark:text-slate-100 dark:hover:bg-emerald-950/40'}`}
              >
                {day.getDate()}
              </button>
            );
          })}
        </fieldset>
      </AnchoredPopover>
    </div>
  );
}
