import { describe, it, expect } from 'vitest';
import { groupTimeline, projectTimeline, reorderTimelineRows } from './view';
import { utcTimelineAxis } from './calendar';

/** One day in UTC milliseconds for checking period boundaries. */
const DAY = 86_400_000;
describe('Timeline projection', () => {
  const rows = ['A', 'B', 'C', 'D'].map((label, i) => ({ id: label, label, rank: i }));
  const bars = rows.slice(0, 3).map(({ id, rank }) => ({
    id,
    label: id,
    row: id,
    start: rank,
    end: rank + 1,
    active: rank !== 1,
  }));
  it('retains group controls, first-seen order and original objects across collapse', () => {
    const byParity = (r: (typeof rows)[number]) => String(r.rank % 2);
    const view = groupTimeline(rows, bars, byParity, new Set(['0']));
    expect(view.groups.map((g) => [g.id, g.collapsed])).toEqual([
      ['0', true],
      ['1', false],
    ]);
    expect(view.groups[0].rows).toEqual([rows[0], rows[2]]);
    expect(view.rows).toEqual([rows[1], rows[3]]);
    expect(view.bars).toEqual([bars[1]]);
    expect(view.bars[0]).toBe(bars[1]);
    expect(groupTimeline(rows, bars, byParity).rows.map((r) => r.id)).toEqual(['A', 'C', 'B', 'D']);
    expect(groupTimeline(rows, bars, byParity, new Set(['0', '1'])).rows).toEqual([]);
  });
  it('moves in either direction and preserves hidden slots and metadata', () => {
    const move = { from: 'D', to: 'A' };
    const sorted = reorderTimelineRows(rows, move, [rows[0], rows[2], rows[3]]);
    expect(sorted).toEqual([rows[3], rows[1], rows[0], rows[2]]);
    expect(sorted[0]).toBe(rows[3]);
    expect(reorderTimelineRows(rows, { from: 'A', to: 'D' })).toEqual([...rows.slice(1), rows[0]]);
    expect(rows[0].id).toBe('A');
    expect(reorderTimelineRows(rows, move, rows.slice(1))).toBe(rows);
    expect(reorderTimelineRows(rows, { from: 'X', to: 'A' })).toBe(rows);
    expect(reorderTimelineRows(rows, { from: 'B', to: 'B' })).toBe(rows);
  });
  it('keeps the original objects and permits app-specific filtering and row order', () => {
    const result = projectTimeline(rows, bars, {
      includeBar: (b) => b.active,
      compareRows: (a, b) => b.rank - a.rank,
      hideEmpty: true,
    });
    expect(result.rows).toEqual([rows[2], rows[0]]);
    expect(result.bars[1]).toBe(bars[2]);
    expect(rows.map((row) => row.rank)).toEqual([0, 1, 2, 3]);
    expect(bars).toHaveLength(3);
  });
  it('can retain empty tracks for drops and removes bars on excluded tracks', () => {
    const result = projectTimeline(rows, bars, { includeRow: (r) => r.rank > 1 });
    expect(result.rows).toEqual(rows.slice(2));
    expect(result.bars).toEqual([bars[2]]);
    expect(projectTimeline(rows, bars, { includeBar: () => false, hideEmpty: true })).toEqual({
      rows: [],
      bars: [],
    });
  });
});
describe('UTC timeline axis', () => {
  it('uses real month boundaries across leap day and the year boundary', () => {
    const axis = utcTimelineAxis('month');
    const view = axis(Date.UTC(2023, 11, 31), Date.UTC(2024, 2, 2), 36 / DAY);
    expect(view.periods.map((p) => (p.end - p.start) / DAY)).toEqual([31, 31, 29, 31]);
    expect(view.periods[1].label).toBe('January 2024');
    expect(view.ticks).toHaveLength(62);
  });
  it('uses Monday boundaries across an epoch in minutes including negative time', () => {
    const week = utcTimelineAxis('week', { epochMs: Date.UTC(2026, 11, 13), unitMs: 60000 });
    const view = week(-60, 2 * 1440, 0.1);
    expect(view.periods.map((p) => p.start)).toEqual([-6 * 1440, 1440]);
    expect(view.ticks.map((t) => t.time)).toEqual([0, 1440]);
  });
  it('shades only outside the shift and thins clock labels when needed', () => {
    const day = utcTimelineAxis('day', { unitMs: DAY / 24, workingHours: [6, 18] });
    const view = day(0, 24, 25);
    expect(view.periods).toHaveLength(1);
    expect(view.shade).toEqual([
      { start: 0, end: 6 },
      { start: 18, end: 24 },
    ]);
    expect(view.ticks.map((t) => t.time)).toEqual([0, 3, 6, 9, 12, 15, 18, 21]);
    expect(day(8, 12, 100).shade).toEqual([]);
  });
  it('rejects invalid shifts and unbounded work', () => {
    expect(() => utcTimelineAxis('day', { workingHours: [17, 8] })).toThrow();
    expect(() => utcTimelineAxis('day', { unitMs: 0 })).toThrow();
    expect(() => utcTimelineAxis('month')(0, DAY * 4000, 1)).toThrow();
  });
});
