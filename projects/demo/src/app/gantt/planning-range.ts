import type { TimelineInterval } from '@daxur-studios/ui';
import { calendarDate, clock, DAY, EPOCH, HOUR, MINUTE_MS } from './time';

/** Keep an explicitly pinned range small even on imported URLs. */
export const MAX_DAYS = 31;
/** Bound the demo's native date fields to four-digit years. */
const DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

export function validRange(value: TimelineInterval) {
  return (
    Number.isSafeInteger(value.start) &&
    Number.isSafeInteger(value.end) &&
    value.end > value.start &&
    value.end - value.start <= MAX_DAYS * DAY &&
    [value.start, value.end - 1].every(
      (time) =>
        Number.isFinite(new Date(EPOCH + time * MINUTE_MS).getTime()) &&
        DATE_FORMAT.test(calendarDate(time)),
    )
  );
}

/** Round-trip native fields exactly. A full-day selection includes its final date. */
export function readRange(first: string, last: string, from = '', until = '') {
  if (!DATE_FORMAT.test(first) || !DATE_FORMAT.test(last)) return null;
  const minute = (date: string, time: string) =>
    (Date.parse(date + 'T' + time + ':00Z') - EPOCH) / MINUTE_MS;
  const start = minute(first, from || '00:00');
  const end = minute(last, until || '00:00') + (until ? 0 : DAY);
  const value = { start, end };
  return validRange(value) &&
    calendarDate(start) === first &&
    calendarDate(end - (until ? 0 : 1)) === last &&
    (!from || clock(start) === from) &&
    (!until || clock(end) === until)
    ? value
    : null;
}

/** Make midnight endings explicit even on the compact range button. */
export function rangeLabel({ start, end }: TimelineInterval) {
  const first = calendarDate(start);
  const last = calendarDate(end - 1);
  if (start % DAY === 0 && end % DAY === 0)
    return first + (first === last ? '' : ' – ' + last) + ' · All day';
  return (
    first +
    ' · ' +
    clock(start) +
    ' – ' +
    (first === calendarDate(end) ? '' : calendarDate(end) + ' · ') +
    clock(end)
  );
}

export function duration(minutes: number) {
  const hours = Math.floor(minutes / HOUR);
  const rest = minutes % HOUR;
  return hours ? hours + ' h' + (rest ? ' ' + rest + ' min' : '') : rest + ' min';
}
