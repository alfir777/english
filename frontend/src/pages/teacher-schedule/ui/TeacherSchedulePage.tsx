import FullCalendar, { type CalendarRef } from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import interactionPlugin from '@fullcalendar/react/interaction';
import ruLocale from '@fullcalendar/react/locales/ru';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import themePlugin from '@fullcalendar/react/themes/breezy';
import '@fullcalendar/react/skeleton.css';
import '@fullcalendar/react/themes/breezy/theme.css';
import '@fullcalendar/react/themes/breezy/palettes/emerald.css';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Plus, Repeat, Settings2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Link } from 'react-router-dom';
import type { ScheduleEvent, ScheduleList } from '@/entities/schedule';
import type { Session } from '@/entities/session';
import type { StudentList } from '@/entities/student-profile';
import {
  CalendarTimeZoneSetting, dateKey, dateTimeLabel, eventDisplayTime, initialTimeZone, localDateTime,
  monthStart, movedEventValues, nearestStart, periodLabel, ScheduleEventForm, type ScheduleValues,
  selectedRange,
} from '@/features/schedule';
import { api, mutate } from '@/shared/api';
import { useLanguage, useUi } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';
import {
  ConfirmDialog, Drawer, ErrorView, Loading, Message, primaryButton,
  quietButton,
} from '@/shared/ui';
import './teacher-calendar.css';

type View = 'day' | 'week' | 'month';
type Editor = {
  kind: 'lesson' | 'blocked';
  event?: ScheduleEvent;
  initialStart?: string;
  initialDuration?: number;
} | null;
const viewNames: Record<View, string> = {
  day: 'timeGridDay', week: 'timeGridWeek', month: 'dayGridMonth',
};

export function TeacherSchedulePage({ session }: { session: Session }) {
  const t = useUi();
  const { language } = useLanguage();
  const { theme } = useTheme();
  const query = useQueryClient();
  const [params] = useSearchParams();
  const calendarRef = useRef<CalendarRef>(null);
  const [timeZone, setTimeZone] = useState(initialTimeZone);
  const [day, setDay] = useState(() => dateKey(new Date(), timeZone));
  const [view, setView] = useState<View>(() => window.innerWidth < 640 ? 'day' : 'week');
  const [editor, setEditor] = useState<Editor>(() =>
    params.get('new') === '1' ? { kind: 'lesson' } : null,
  );
  const [selectedEvent, setSelectedEvent] = useState<ScheduleEvent | null>(null);
  const [cancelEvent, setCancelEvent] = useState<ScheduleEvent | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingEvent, setPendingEvent] = useState<{ id: number; start: string; end: string } | null>(null);
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const [first, last] = selectedRange(day, view);
  const selectedStudentId = Number(params.get('student')) || undefined;
  const students = useQuery({
    queryKey: ['students'], queryFn: () => api<StudentList>('/teacher/students'),
  });
  const calendar = useQuery({
    queryKey: ['teacher-schedule', first, last, timeZone],
    queryFn: () => api<ScheduleList>(
      `/teacher/schedule?date_from=${first}&date_to=${last}&time_zone=${encodeURIComponent(timeZone)}`,
    ),
  });
  const upcoming = useQuery({
    queryKey: ['teacher-schedule-upcoming', 5],
    queryFn: () => api<ScheduleList>('/teacher/schedule/upcoming?limit=5'),
  });
  const activeEvents = calendar.data?.events.filter((event) => event.status === 'active') || [];

  async function refresh() {
    await Promise.all([
      query.invalidateQueries({ queryKey: ['teacher-schedule'] }),
      query.invalidateQueries({ queryKey: ['teacher-schedule-upcoming'] }),
      query.invalidateQueries({ queryKey: ['learner-schedule-upcoming'] }),
    ]);
  }

  function create(kind: 'lesson' | 'blocked', initialStart?: string, initialDuration?: number) {
    setProblem('');
    setSelectedEvent(null);
    setEditor({
      kind,
      initialStart: initialStart || nearestStart(day, activeEvents, timeZone),
      initialDuration,
    });
  }

  async function save(values: ScheduleValues) {
    if (!editor || busy) return;
    setBusy(true);
    setProblem('');
    try {
      if (editor.event) {
        await mutate(`/teacher/schedule/${editor.event.id}`, session.csrf, values, 'PATCH');
      } else {
        await mutate('/teacher/schedule', session.csrf, { ...values, kind: editor.kind });
      }
      await refresh();
      setNotice(editor.event ? t('Занятие обновлено') : t('Добавлено в расписание'));
      setEditor(null);
    } catch (cause) {
      setProblem((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function move(event: ScheduleEvent, start: Date, end: Date, revert: () => void) {
    if (busy) {
      revert();
      return;
    }
    const values = movedEventValues(event, start, end, timeZone);
    if (values.duration_minutes < 15 || values.duration_minutes > 480) {
      revert();
      setProblem(t('Длительность занятия должна быть от 15 до 480 минут.'));
      return;
    }
    setPendingEvent({ id: event.id, start: start.toISOString(), end: end.toISOString() });
    setBusy(true);
    setProblem('');
    try {
      await mutate(`/teacher/schedule/${event.id}`, session.csrf, values, 'PATCH');
      await refresh();
      setNotice(t('Занятие обновлено'));
    } catch (cause) {
      revert();
      setProblem((cause as Error).message);
    } finally {
      setPendingEvent(null);
      setBusy(false);
    }
  }

  async function cancel() {
    if (!cancelEvent || busy) return;
    setBusy(true);
    setProblem('');
    try {
      await mutate(`/teacher/schedule/${cancelEvent.id}/cancel`, session.csrf, {});
      await refresh();
      setNotice(t('Интервал отменён'));
      setCancelEvent(null);
    } catch (cause) {
      setProblem((cause as Error).message);
      setCancelEvent(null);
    } finally {
      setBusy(false);
    }
  }

  function navigate(action: 'prev' | 'next' | 'today') {
    const api = calendarRef.current?.getApi();
    if (!api) return;
    api[action]();
  }

  function changeView(next: View) {
    calendarRef.current?.getApi().changeView(viewNames[next]);
    setView(next);
  }

  function openSelectedDate(instant: Date, allDay: boolean, duration?: number) {
    const value = localDateTime(instant.toISOString(), timeZone);
    const initialStart = allDay ? `${value.slice(0, 10)}T09:00` : value;
    create('lesson', initialStart, duration);
  }

  const selectedStudent = selectedEvent?.student_name || t('Недоступно');
  return (
    <div className="teacher-schedule-page mx-auto max-w-[1700px] px-3 py-3 sm:px-5 lg:px-6">
      <h1 className="mb-2 text-lg font-semibold md:sr-only">{t('Расписание')}</h1>
      <Message error={problem} success={notice} />
      <section className="teacher-schedule-panel flex min-h-0 flex-col rounded-2xl border border-stone-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-3 py-2 dark:border-slate-800 sm:px-4">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <button type="button" className={quietButton} onClick={() => navigate('today')}>{t('Сегодня')}</button>
            <div className="flex items-center">
              <button type="button" className="rounded-lg p-2 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:hover:bg-slate-800" aria-label={t('Назад')} onClick={() => navigate('prev')}><ChevronLeft size={17} /></button>
              <button type="button" className="rounded-lg p-2 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:hover:bg-slate-800" aria-label={t('Вперёд')} onClick={() => navigate('next')}><ChevronRight size={17} /></button>
            </div>
            <h2 className="min-w-0 text-sm font-semibold sm:text-base">{periodLabel(view === 'month' ? monthStart(day) : first, last, view, language)}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border border-stone-200 p-0.5 dark:border-slate-700">
              {(['day', 'week', 'month'] as const).map((mode) => (
                <button key={mode} type="button" aria-pressed={view === mode} onClick={() => changeView(mode)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition sm:text-sm ${view === mode ? 'bg-emerald-700 text-white' : 'text-stone-600 hover:bg-stone-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
                  {mode === 'day' ? t('День') : mode === 'week' ? t('Неделя') : t('Месяц')}
                </button>
              ))}
            </div>
            <button type="button" className={quietButton} onClick={() => create('blocked')}><Clock3 size={15} /><span className="hidden sm:inline">{t('Закрыть время')}</span></button>
            <Link to="/booking-settings" className={quietButton}><Settings2 size={15} /><span className="hidden sm:inline">{t('Настройки бронирования')}</span></Link>
            <button type="button" className={primaryButton} onClick={() => create('lesson')}><Plus size={16} />{t('Занятие')}</button>
          </div>
        </div>
        {calendar.error && <div className="p-4"><ErrorView message={calendar.error.message} /></div>}
        {calendar.isLoading && <div className="px-5 py-2"><Loading /></div>}
        <div className="teacher-calendar min-h-0 flex-1" aria-busy={calendar.isFetching || busy}>
          <FullCalendar
            ref={calendarRef}
            plugins={[themePlugin, dayGridPlugin, timeGridPlugin, interactionPlugin]}
            initialView={viewNames[view]}
            initialDate={day}
            headerToolbar={false}
            timeZone={timeZone}
            colorScheme={theme}
            locale={language === 'ru' ? ruLocale : 'en'}
            firstDay={1}
            height="100%"
            expandRows={false}
            allDaySlot={false}
            nowIndicator
            selectable
            selectMirror
            selectLongPressDelay={300}
            eventLongPressDelay={300}
            selectOverlap={false}
            editable={!busy}
            eventOverlap={false}
            eventResizableFromStart={false}
            slotDuration="00:30:00"
            slotMinHeight={23}
            slotHeaderInterval="01:00"
            slotHeaderFormat={{ hour: '2-digit', minute: '2-digit', hour12: false, omitZeroMinute: false }}
            snapDuration="00:15:00"
            slotMinTime="00:00:00"
            slotMaxTime="24:00:00"
            scrollTime="08:00:00"
            fixedWeekCount={false}
            dayMaxEvents={2}
            moreLinkClick="popover"
            dayCellClass="schedule-day-cell"
            slotLaneClass="schedule-slot-lane"
            eventMinHeight={16}
            eventShortHeight={28}
            datesSet={(info) => {
              const nextView: View = info.view.type === 'timeGridDay' ? 'day' : info.view.type === 'dayGridMonth' ? 'month' : 'week';
              setView(nextView);
              setDay(dateKey(info.view.calendar.getDate(), timeZone));
            }}
            dateClick={(info) => openSelectedDate(info.date, info.allDay)}
            select={(info) => {
              const duration = info.allDay ? 60 : Math.round((info.end.getTime() - info.start.getTime()) / 60000);
              if (duration > 480) {
                setProblem(t('Длительность занятия должна быть от 15 до 480 минут.'));
              } else {
                openSelectedDate(info.start, info.allDay, duration);
              }
              info.view.calendar.unselect();
            }}
            events={activeEvents.map((event) => ({
              id: String(event.id),
              start: pendingEvent?.id === event.id ? pendingEvent.start : event.starts_at,
              end: pendingEvent?.id === event.id ? pendingEvent.end : event.ends_at,
              title: event.student_name || t('Недоступно'),
              className: event.kind === 'blocked' ? 'schedule-blocked' : 'schedule-lesson',
              extendedProps: { isRecurring: event.is_recurring },
            }))}
            eventContent={(info) => {
              const { start, end, duration } = eventDisplayTime(info.event.start, info.event.end, timeZone);
              return (
                <span className={`schedule-event-content ${duration >= 45 && info.view.type !== 'dayGridMonth' ? 'schedule-tall-event' : ''} ${info.view.type === 'dayGridMonth' ? 'schedule-month-event' : ''}`} title={`${info.event.title} · ${start}–${end}`}>
                  {info.event.extendedProps.isRecurring && <Repeat size={12} aria-label={t('Повторяющееся занятие')} />}
                  <strong>{info.event.title}</strong>
                  {start && end && <span>{duration < 45 ? start : `${start}–${end}`}</span>}
                </span>
              );
            }}
            eventClick={(info) => {
              setProblem('');
              const event = activeEvents.find((item) => String(item.id) === info.event.id);
              if (event) setSelectedEvent(event);
            }}
            eventDrop={(info) => {
              const event = activeEvents.find((item) => String(item.id) === info.event.id);
              if (event && info.event.start && info.event.end) {
                void move(event, info.event.start, info.event.end, info.revert);
              } else {
                info.revert();
              }
            }}
            eventResize={(info) => {
              const event = activeEvents.find((item) => String(item.id) === info.event.id);
              if (event && info.event.start && info.event.end) {
                void move(event, info.event.start, info.event.end, info.revert);
              } else {
                info.revert();
              }
            }}
          />
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-stone-200 px-3 py-2 text-xs text-stone-500 dark:border-slate-800 dark:text-slate-400 sm:px-4">
          <CalendarTimeZoneSetting timeZone={timeZone} onChange={setTimeZone} />
          <details className="group relative">
            <summary className="flex cursor-pointer list-none items-center gap-1 font-medium hover:text-emerald-700 dark:hover:text-emerald-300"><CalendarDays size={15} />{t('Ближайшие занятия')} · {upcoming.data?.events.length || 0}</summary>
            <div className="absolute right-0 bottom-full z-30 mb-2 max-h-72 w-72 overflow-y-auto rounded-xl border border-stone-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900">
              {upcoming.isLoading ? <Loading /> : upcoming.error ? <Message error={upcoming.error.message} /> : upcoming.data?.events.length ? upcoming.data.events.map((event) => (
                <button key={event.id} type="button" className="block w-full rounded-lg px-2 py-2 text-left hover:bg-emerald-50 dark:hover:bg-slate-800"
                  onClick={() => { calendarRef.current?.getApi().gotoDate(event.starts_at); changeView('day'); }}>
                  <span className="block truncate font-semibold">{event.student_name}</span>
                  <span className="block text-stone-500 dark:text-slate-400">{dateTimeLabel(event.starts_at, timeZone, language)}</span>
                </button>
              )) : <p>{t('Ближайших занятий пока нет.')}</p>}
            </div>
          </details>
        </div>
      </section>
      {selectedEvent && (
        <Drawer title={selectedEvent.kind === 'blocked' ? t('Недоступно') : selectedStudent} onClose={() => setSelectedEvent(null)}>
          <div className="space-y-4 text-sm">
            <p className="text-lg font-semibold">{selectedEvent.title}</p>
            <p className="text-stone-600 dark:text-slate-300">{dateTimeLabel(selectedEvent.starts_at, timeZone, language)} · {selectedEvent.duration_minutes} {t('мин')}</p>
            {selectedEvent.notes && <p className="rounded-lg bg-stone-50 p-3 dark:bg-slate-800">{selectedEvent.notes}</p>}
            <div className="flex flex-wrap gap-2 border-t border-stone-200 pt-4 dark:border-slate-800">
              <button type="button" className={primaryButton} onClick={() => { setEditor({ kind: selectedEvent.kind, event: selectedEvent }); setSelectedEvent(null); }}>{t('Изменить интервал')}</button>
              <button type="button" className={quietButton} onClick={() => { setCancelEvent(selectedEvent); setSelectedEvent(null); }}>{selectedEvent.kind === 'blocked' ? t('Удалить блок') : t('Отменить занятие')}</button>
            </div>
          </div>
        </Drawer>
      )}
      {editor && (
        <Drawer title={editor.event ? t('Изменить интервал') : editor.kind === 'lesson' ? t('Новое занятие') : t('Закрыть время')}
          onClose={() => { setEditor(null); setProblem(''); }}>
          {!editor.event && (
            <div className="mb-5 flex rounded-lg border border-stone-200 p-1 dark:border-slate-700">
              {(['lesson', 'blocked'] as const).map((kind) => (
                <button key={kind} type="button" className={`flex-1 rounded-md px-3 py-2 text-sm ${editor.kind === kind ? 'bg-emerald-700 text-white' : 'hover:bg-stone-100 dark:hover:bg-slate-800'}`}
                  onClick={() => setEditor({ ...editor, kind })}>{kind === 'lesson' ? t('Занятие') : t('Закрыть время')}</button>
              ))}
            </div>
          )}
          <ScheduleEventForm
            key={`${editor.event?.id || 'new'}-${editor.kind}-${editor.initialStart || ''}`}
            kind={editor.kind} event={editor.event} day={day}
            initialStart={editor.initialStart} initialDuration={editor.initialDuration}
            timeZone={timeZone} students={students.data?.students || []}
            selectedStudentId={selectedStudentId} busy={busy} error={problem}
            onSubmit={(values) => void save(values)}
          />
        </Drawer>
      )}
      {cancelEvent && (
        <ConfirmDialog title={cancelEvent.kind === 'lesson' ? t('Отменить занятие?') : t('Удалить блок времени?')}
          description={t('Интервал останется в истории расписания.')}
          confirmLabel={t('Подтвердить отмену')}
          onClose={() => setCancelEvent(null)} onConfirm={() => void cancel()} />
      )}
    </div>
  );
}
