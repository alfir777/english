import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addMonths,
  bookingMonthCells,
  dateKey,
  eventDisplayTime,
  localDateTime,
  movedEventValues,
  nearestStart,
  periodLabel,
  selectedRange,
  timeZoneLabel,
} from '../src/features/schedule/model/dates.ts';
import { formatTimeZone } from '../src/shared/lib/timeZones.ts';
import { isValidTime } from '../src/shared/lib/time.ts';

test('calendar dates preserve the selected date and clamp short months', () => {
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28');
  assert.deepEqual(selectedRange('2026-12-18', 'week'), [
    '2026-12-14',
    '2026-12-21',
  ]);
  assert.deepEqual(selectedRange('2026-12-18', 'month'), [
    '2026-11-30',
    '2027-01-11',
  ]);
  assert.match(
    periodLabel('2026-12-01', '2027-01-01', 'month', 'ru'),
    /декабрь 2026/,
  );
  assert.match(
    periodLabel('2026-12-14', '2026-12-21', 'week', 'ru'),
    /^14–20 /,
  );
});

test('booking calendar marks actual month dates and aligns weeks from Monday', () => {
  const cells = bookingMonthCells('2026-12-01');
  assert.equal(cells.length % 7, 0);
  assert.equal(
    cells.findIndex((cell) => cell.date === '2026-12-01'),
    1,
  );
  assert.equal(cells.filter((cell) => cell.date).length, 31);
  assert.equal(cells.at(-1)?.day, null);
});

test('UTC instants render in the chosen time zone', () => {
  assert.equal(
    dateKey('2026-12-18T04:00:00Z', 'Asia/Yekaterinburg'),
    '2026-12-18',
  );
  assert.equal(
    localDateTime('2026-12-18T04:00:00Z', 'Asia/Yekaterinburg'),
    '2026-12-18T09:00',
  );
  assert.match(
    timeZoneLabel('Asia/Yekaterinburg', 'ru', new Date('2026-12-18T04:00:00Z')),
    /\(UTC\+05:00\) Екатеринбург/,
  );
});

test('time-zone labels localize city names and compute seasonal offsets', () => {
  assert.equal(
    formatTimeZone('Asia/Almaty', 'ru', new Date('2026-01-15T00:00:00Z')),
    '(UTC+05:00) Алматы',
  );
  assert.equal(
    formatTimeZone('Europe/Moscow', 'en', new Date('2026-01-15T00:00:00Z')),
    '(UTC+03:00) Moscow',
  );
  assert.match(
    formatTimeZone('America/New_York', 'en', new Date('2026-01-15T12:00:00Z')),
    /UTC-05:00/,
  );
  assert.match(
    formatTimeZone('America/New_York', 'en', new Date('2026-07-15T12:00:00Z')),
    /UTC-04:00/,
  );
});

test('time values accept valid HH:mm and reject out-of-range or partial input', () => {
  assert.equal(isValidTime('00:00'), true);
  assert.equal(isValidTime('23:59'), true);
  assert.equal(isValidTime('9:00'), false);
  assert.equal(isValidTime('24:00'), false);
  assert.equal(isValidTime('12:60'), false);
  assert.equal(isValidTime(''), false);
});

test('new lessons choose the next free hour in the visible day', () => {
  const events = [
    {
      starts_at: '2026-12-18T04:00:00Z',
      ends_at: '2026-12-18T05:00:00Z',
      status: 'active',
    },
  ];
  assert.equal(
    nearestStart(
      '2026-12-18',
      events,
      'Asia/Yekaterinburg',
      new Date('2026-12-18T00:00:00Z'),
    ),
    '2026-12-18T10:00',
  );
});

test('dragging and resizing preserve event data while converting the chosen zone', () => {
  const event = { title: 'Speaking', notes: 'Unit 2' };
  assert.deepEqual(
    movedEventValues(
      event,
      new Date('2026-12-18T07:00:00Z'),
      new Date('2026-12-18T08:30:00Z'),
      'Asia/Yekaterinburg',
    ),
    {
      local_start: '2026-12-18T12:00',
      duration_minutes: 90,
      time_zone: 'Asia/Yekaterinburg',
      ...event,
    },
  );
});

test('temporary calendar events without dates do not crash rendering', () => {
  assert.deepEqual(
    eventDisplayTime(undefined, undefined, 'Asia/Yekaterinburg'),
    {
      start: '',
      end: '',
      duration: 0,
    },
  );
});
