import { formatTimeZone } from '../../../shared/lib/timeZones.ts';

export function initialTimeZone(): string {
  try {
    const saved = localStorage.getItem('english-schedule-time-zone');
    if (saved && validTimeZone(saved)) return saved;
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function validTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function dateKey(instant: string | Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(typeof instant === 'string' ? new Date(instant) : instant);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
}

export function localTime(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(instant));
}

export function localMinutes(instant: string, timeZone: string): number {
  const [hours, minutes] = localTime(instant, timeZone).split(':').map(Number);
  return hours * 60 + minutes;
}

export function localDateTime(instant: string, timeZone: string): string {
  return `${dateKey(instant, timeZone)}T${localTime(instant, timeZone)}`;
}

export function addDays(day: string, offset: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function addMonths(day: string, offset: number): string {
  const [year, month, date] = day.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + offset, 1, 12));
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(date, last));
  return target.toISOString().slice(0, 10);
}

export function monthStart(day: string): string {
  return `${day.slice(0, 7)}-01`;
}

export function monthEnd(day: string): string {
  return addMonths(monthStart(day), 1);
}

export function bookingMonthCells(
  month: string,
): { key: string; date: string | null; day: number | null }[] {
  const [year, monthNumber] = month.slice(0, 7).split('-').map(Number);
  const first = `${month.slice(0, 7)}-01`;
  const offset = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const cells: { key: string; date: string | null; day: number | null }[] = [];
  for (let count = offset; count > 0; count -= 1) {
    cells.push({
      key: `blank-${addDays(first, -count)}`,
      date: null,
      day: null,
    });
  }
  for (let day = 1; day <= days; day += 1) {
    const date = `${month.slice(0, 7)}-${String(day).padStart(2, '0')}`;
    cells.push({ key: date, date, day });
  }
  let trailing = 1;
  while (cells.length % 7) {
    const date = addDays(
      `${month.slice(0, 7)}-${String(days).padStart(2, '0')}`,
      trailing,
    );
    cells.push({ key: `blank-${date}`, date: null, day: null });
    trailing += 1;
  }
  return cells;
}

export function selectedRange(
  day: string,
  view: 'day' | 'week' | 'month',
): [string, string] {
  if (view === 'day') return [day, addDays(day, 1)];
  if (view === 'week') {
    const first = weekStart(day);
    return [first, addDays(first, 7)];
  }
  const first = weekStart(monthStart(day));
  return [first, addDays(first, 42)];
}

export function periodLabel(
  first: string,
  lastExclusive: string,
  view: 'day' | 'week' | 'month',
  language: string,
): string {
  const locale = language === 'ru' ? 'ru-RU' : 'en-US';
  const format = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  if (view === 'month')
    return new Intl.DateTimeFormat(locale, {
      timeZone: 'UTC',
      month: 'long',
      year: 'numeric',
    }).format(new Date(`${first}T12:00:00Z`));
  if (view === 'day') return format.format(new Date(`${first}T12:00:00Z`));
  const last = addDays(lastExclusive, -1);
  if (first.slice(0, 7) === last.slice(0, 7)) {
    return `${Number(first.slice(-2))}–${format.format(new Date(`${last}T12:00:00Z`))}`;
  }
  return `${format.format(new Date(`${first}T12:00:00Z`))} – ${format.format(new Date(`${last}T12:00:00Z`))}`;
}

export function timeZoneLabel(
  timeZone: string,
  language: string,
  now = new Date(),
): string {
  return formatTimeZone(timeZone, language, now);
}

export function nearestStart(
  day: string,
  events: { starts_at: string; ends_at: string; status: string }[],
  timeZone: string,
  now = new Date(),
): string {
  const today = dateKey(now, timeZone);
  const minute =
    day === today ? localMinutes(now.toISOString(), timeZone) : 9 * 60;
  let candidate = Math.max(9 * 60, Math.ceil(minute / 30) * 30);
  for (; candidate < 22 * 60; candidate += 30) {
    const slotStart = Date.parse(`${day}T00:00:00Z`) + candidate * 60_000;
    const collision = events.some(
      (event) =>
        event.status === 'active' &&
        Date.parse(`${localDateTime(event.starts_at, timeZone)}:00Z`) <
          slotStart + 3_600_000 &&
        Date.parse(`${localDateTime(event.ends_at, timeZone)}:00Z`) > slotStart,
    );
    if (!collision) break;
  }
  if (candidate >= 22 * 60) return `${addDays(day, 1)}T09:00`;
  return `${day}T${String(Math.floor(candidate / 60)).padStart(2, '0')}:${String(candidate % 60).padStart(2, '0')}`;
}

export function movedEventValues(
  event: { title: string; notes?: string },
  start: Date,
  end: Date,
  timeZone: string,
) {
  return {
    local_start: localDateTime(start.toISOString(), timeZone),
    duration_minutes: Math.round((end.getTime() - start.getTime()) / 60_000),
    time_zone: timeZone,
    title: event.title,
    notes: event.notes || '',
  };
}

export function eventDisplayTime(
  startDate: Date | null | undefined,
  endDate: Date | null | undefined,
  timeZone: string,
) {
  return {
    start: startDate ? localTime(startDate.toISOString(), timeZone) : '',
    end: endDate ? localTime(endDate.toISOString(), timeZone) : '',
    duration:
      startDate && endDate
        ? (endDate.getTime() - startDate.getTime()) / 60_000
        : 0,
  };
}

export function weekStart(day: string): string {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  return addDays(day, -(weekday === 0 ? 6 : weekday - 1));
}

export function dayLabel(day: string, language: string): string {
  return new Intl.DateTimeFormat(language === 'ru' ? 'ru-RU' : 'en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(`${day}T12:00:00Z`));
}

export function dateTimeLabel(
  instant: string,
  timeZone: string,
  language: string,
): string {
  return new Intl.DateTimeFormat(language === 'ru' ? 'ru-RU' : 'en-US', {
    timeZone,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(instant));
}
