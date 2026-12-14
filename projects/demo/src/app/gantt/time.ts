/** Time formats stay in the application so the library can handle media frames too. */
export const HOUR = 60;
/** Repeat the clock on either side of midnight. */
export const DAY = 24 * HOUR;
/** Keep this sample anchored to its published schedule, independent of device timezone. */
export const EPOCH = Date.UTC(2026, 11, 13);
/** Map the planner's minute units to UTC timestamps. */
export const MINUTE_MS = 60_000;
/** Share the date formatter across hundreds of summary cells. */
const shortDate = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
export function dateLabel(value: number) {
  return shortDate.format(EPOCH + value * MINUTE_MS);
}
/** Consistent two-digit clocks. */
export function pad(value: number) {
  return String(value).padStart(2, '0');
}
export function clock(value: number) {
  const minutes = ((Math.round(value) % DAY) + DAY) % DAY;
  return pad(Math.floor(minutes / HOUR)) + ':' + pad(minutes % HOUR);
}

/** Allow a native date field to jump across pages without device timezone drift. */
export function calendarDate(start: number) {
  return new Date(EPOCH + Math.floor(start / DAY) * DAY * MINUTE_MS).toISOString().split('T')[0];
}
/** Change the UTC day while keeping the current time of day. */
export function onDate(start: number, value: string) {
  const utc = Date.parse(value);
  if (!Number.isFinite(utc) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return start;
  return (utc - EPOCH) / MINUTE_MS + start - Math.floor(start / DAY) * DAY;
}
