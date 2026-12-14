import { describe, expect, it } from 'vitest';
import { makeRoster, findCrew, activities, crewWindow } from './roster';
import { DAY, calendarDate, onDate } from './time';

describe('Crewing sample', () => {
  const people = makeRoster();
  it('finds people and activities outside the rendered slice by role, name, staff id or flight', () => {
    expect(findCrew(people, 'c 5000', 0)[0].person.id).toBe('C5000');
    expect(findCrew(people, 'DX220', 0)[0]).toMatchObject({
      start: 410,
      end: 490,
      label: 'DX 220',
    });
    expect(findCrew(people, 'maya chen', 0)[0].person.id).toBe('C0001');
    expect(findCrew(people, 'first officer', 0)[0].person.id).toBe('C0002');
    expect(findCrew(people, 'standby', 0)[0].person.id).toBe('C0004');
    expect(findCrew(people, 'dx105', 0).some((x) => x.person.id === 'C0001')).toBe(true);
    expect(findCrew(people, 'dx105', 21).some((x) => x.person.id === 'C0001')).toBe(false);
  });
  it('keeps standby continuous, rolls backwards and gives every shift one bottom rail', () => {
    const bounds = { first: 0, last: 5, from: -8, to: 8 };
    const bars = activities(people, bounds, false);
    const reserve = bars.filter((b) => b.row === 'C0004' && b.kind === 'standby');
    expect(reserve).toHaveLength(1);
    expect(reserve[0]).toMatchObject({ start: 0, end: 7 * DAY });
    expect(bars.some((b) => b.start < 0)).toBe(true);
    expect(new Set(bars.map((b) => b.id)).size).toBe(bars.length);
    const week = activities(people, bounds, true);
    expect(week.filter((b) => b.kind === 'duty').map((b) => b.duty)).toEqual(
      bars.filter((b) => b.kind === 'taxi').map((b) => b.duty),
    );
    for (const b of bars) {
      expect(b.start).toBeGreaterThanOrEqual(b.duty.start);
      expect(b.end).toBeLessThanOrEqual(b.duty.end);
    }
  });
  it('bounds pages through distant jumps and returns the same activities on a round trip', () => {
    for (const day of [-10000, -97, -1, 0, 1, 348, 10000]) {
      for (const firstRow of [0, 31, 32, 4990, 1224]) {
        const window = { firstRow, lastRow: firstRow + 9, start: day * DAY, end: day * DAY + 600 };
        const bounds = crewWindow(window);
        const page = activities(people, bounds, false);
        expect(page.length).toBeLessThanOrEqual(128 * 3 * 5);
        const visible = page.filter(
          (b) =>
            b.person.index >= firstRow &&
            b.person.index <= firstRow + 9 &&
            b.start < window.end &&
            b.end > window.start,
        );
        expect(new Set(visible.map((b) => b.row)).size).toBe(10);
        expect(visible).toEqual(
          activities(
            people,
            { first: firstRow, last: firstRow + 10, from: day, to: day },
            false,
          ).filter((b) => b.start < window.end && b.end > window.start),
        );
      }
    }
  });
});

it('keeps the UTC time on either side of midnight when jumping by date', () => {
  expect(calendarDate(-1)).toBe('2026-12-12');
  expect(onDate(-1, '2026-12-13')).toBe(DAY - 1);
  expect(onDate(123, '')).toBe(123);
  expect(onDate(123, '2027-01-01')).toBe(19 * DAY + 123);
});
