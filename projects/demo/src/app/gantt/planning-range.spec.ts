import { expect, it } from 'vitest';
import { readRange, rangeLabel, validRange } from './planning-range';
import { DAY } from './time';

it('includes the entire final UTC day and accepts negative times', () => {
  const days = readRange('2026-12-12', '2026-12-13')!;
  expect(days).toEqual({ start: -DAY, end: DAY });
  expect(rangeLabel(days)).toBe('2026-12-12 – 2026-12-13 · All day');
});
it('shows an exact crossing with both dates including the year', () => {
  const night = readRange('2026-12-31', '2027-01-01', '23:55', '00:15')!;
  expect(night.end - night.start).toBe(20);
  expect(rangeLabel(night)).toBe('2026-12-31 · 23:55 – 2027-01-01 · 00:15');
});
it('rejects invalid dates, zero intervals, reversed times and oversized URL spans', () => {
  expect(readRange('2026-02-29', '2026-03-02')).toBeNull();
  expect(readRange('2026-12-13', '2026-12-13', '08:00', '08:00')).toBeNull();
  expect(readRange('2026-12-13', '2026-12-13', '08:00', '07:59')).toBeNull();
  expect(readRange('2026-12-13', '2026-12-14', '24:00', '02:00')).toBeNull();
  expect(validRange({ start: 0, end: 32 * DAY })).toBe(false);
  expect(validRange({ start: 0, end: 31 * DAY })).toBe(true);
});
