import assert from 'node:assert/strict';
import test from 'node:test';
import { addMonths, dateKey, eventDisplayTime, localDateTime, movedEventValues, nearestStart, periodLabel, selectedRange, timeZoneLabel } from '../src/features/schedule/model/dates.ts';

test('calendar dates preserve the selected date and clamp short months', () => {
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28');
  assert.deepEqual(selectedRange('2026-12-18', 'week'), ['2026-12-14', '2026-12-21']);
  assert.deepEqual(selectedRange('2026-12-18', 'month'), ['2026-11-30', '2027-01-11']);
  assert.match(periodLabel('2026-12-01', '2027-01-01', 'month', 'ru'), /декабрь 2026/);
  assert.match(periodLabel('2026-12-14', '2026-12-21', 'week', 'ru'), /^14–20 /);
});

test('UTC instants render in the chosen time zone', () => {
  assert.equal(dateKey('2026-12-18T04:00:00Z', 'Asia/Yekaterinburg'), '2026-12-18');
  assert.equal(localDateTime('2026-12-18T04:00:00Z', 'Asia/Yekaterinburg'), '2026-12-18T09:00');
  assert.match(timeZoneLabel('Asia/Yekaterinburg', 'ru', new Date('2026-12-18T04:00:00Z')), /GMT\+5/);
});

test('new lessons choose the next free hour in the visible day', () => {
  const events = [{ starts_at: '2026-12-18T04:00:00Z', ends_at: '2026-12-18T05:00:00Z', status: 'active' }];
  assert.equal(nearestStart('2026-12-18', events, 'Asia/Yekaterinburg', new Date('2026-12-18T00:00:00Z')), '2026-12-18T10:00');
});

test('dragging and resizing preserve event data while converting the chosen zone', () => {
  const event = { title: 'Speaking', notes: 'Unit 2' };
  assert.deepEqual(
    movedEventValues(event, new Date('2026-12-18T07:00:00Z'), new Date('2026-12-18T08:30:00Z'), 'Asia/Yekaterinburg'),
    { local_start: '2026-12-18T12:00', duration_minutes: 90, time_zone: 'Asia/Yekaterinburg', ...event },
  );
});

test('temporary calendar events without dates do not crash rendering', () => {
  assert.deepEqual(eventDisplayTime(undefined, undefined, 'Asia/Yekaterinburg'), {
    start: '', end: '', duration: 0,
  });
});
