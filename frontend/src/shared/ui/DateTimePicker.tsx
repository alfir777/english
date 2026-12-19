import { useUi } from '@/shared/i18n';
import { DatePicker } from './DatePicker';
import { TimePicker } from './TimePicker';

function todayValue(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}

export function DateTimePicker({
  value,
  onValueChange,
  ariaLabel,
  step = 15,
  required = false,
  name,
  minDate,
  className = '',
}: {
  value: string;
  onValueChange: (value: string) => void;
  ariaLabel: string;
  step?: 15 | 30;
  required?: boolean;
  name?: string;
  minDate?: string;
  className?: string;
}) {
  const t = useUi();
  const [date = '', time = ''] = value.split('T');
  const updateDate = (nextDate: string) =>
    onValueChange(`${nextDate}T${time || '09:00'}`);
  const updateTime = (nextTime: string) =>
    onValueChange(`${date || todayValue()}T${nextTime}`);

  return (
    <div
      className={`grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(130px,.6fr)] ${className}`}
    >
      {name && <input type="hidden" name={name} value={value} />}
      <div className="grid min-w-0 gap-1.5">
        <span className="text-xs font-medium text-stone-600 dark:text-slate-300">
          {t('Дата')}
        </span>
        <DatePicker
          value={date}
          onValueChange={updateDate}
          ariaLabel={`${ariaLabel} · ${t('Дата')}`}
          min={minDate}
          required={required}
        />
      </div>
      <div className="grid min-w-0 gap-1.5">
        <span className="text-xs font-medium text-stone-600 dark:text-slate-300">
          {t('Время')}
        </span>
        <TimePicker
          value={time}
          onValueChange={updateTime}
          ariaLabel={`${ariaLabel} · ${t('Время')}`}
          step={step}
          required={required}
        />
      </div>
    </div>
  );
}
