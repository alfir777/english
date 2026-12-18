import { Settings2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLanguage, useUi } from '@/shared/i18n';
import { field, primaryButton } from '@/shared/ui';
import { timeZoneLabel, validTimeZone } from '../model/dates';

export function CalendarTimeZoneSetting({
  timeZone,
  onChange,
  placement = 'top',
}: {
  timeZone: string;
  onChange: (value: string) => void;
  placement?: 'top' | 'bottom';
}) {
  const t = useUi();
  const { language } = useLanguage();
  const details = useRef<HTMLDetailsElement>(null);
  const [draft, setDraft] = useState(timeZone);
  const [error, setError] = useState('');
  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (details.current && !details.current.contains(event.target as Node)) {
        details.current.open = false;
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && details.current) details.current.open = false;
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  function apply() {
    const value = draft.trim();
    if (!validTimeZone(value)) {
      setError(t('Укажите корректный часовой пояс.'));
      return;
    }
    onChange(value);
    setDraft(value);
    setError('');
    try {
      localStorage.setItem('english-schedule-time-zone', value);
    } catch {
      /* Optional preference. */
    }
    if (details.current) details.current.open = false;
  }

  return (
    <details ref={details} className="group relative">
      <summary className="flex cursor-pointer list-none items-center gap-1 rounded-md px-1 py-1 hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:hover:text-emerald-300">
        <Settings2 size={14} />{timeZoneLabel(timeZone, language)}
      </summary>
      <div className={`absolute left-0 z-30 w-64 rounded-xl border border-stone-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900 ${placement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'}`}>
        <label htmlFor="calendar-time-zone" className="mb-2 block text-xs font-semibold">{t('Часовой пояс')}</label>
        <input id="calendar-time-zone" className={field} list="calendar-time-zones" value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); apply(); } }} />
        <datalist id="calendar-time-zones">
          {[timeZone, 'UTC', 'Europe/Moscow', 'Asia/Yekaterinburg', 'Europe/London'].filter((zone, index, all) => all.indexOf(zone) === index).map((zone) => <option key={zone} value={zone} />)}
        </datalist>
        {error && <p role="alert" className="mt-2 text-xs text-rose-600">{error}</p>}
        <button type="button" className={`${primaryButton} mt-2 w-full`} onClick={apply}>{t('Применить')}</button>
      </div>
    </details>
  );
}
