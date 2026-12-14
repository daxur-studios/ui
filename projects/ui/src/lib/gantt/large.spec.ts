import { it, expect } from 'vitest';
import { TimelineDirectory } from './packing';
import { layoutTimeline, queryTimeline } from './timeline';
/** Structural load coverage without wall-clock assertions on shared machines. */
it('indexes 100,000 stacked bars and queries only the requested time and row slice', () => {
  const rows = Array.from({ length: 5000 }, (_, i) => ({ id: String(i), label: 'Row ' + i }));
  const bars = rows.flatMap((row) =>
    Array.from({ length: 20 }, (_, n) => ({
      id: row.id + '/' + n,
      row: row.id,
      label: 'Slot',
      start: n * 60,
      end: n * 60 + 90,
    })),
  );
  const { tracks, height, items } = layoutTimeline(rows, bars);
  expect(height).toBe(10000);
  expect(items.size).toBe(100000);
  for (let i = 0; i < 200; i++) {
    const r = (i * 137) % 4995;
    const t = (i * 37) % 1200;
    const range = queryTimeline(tracks, 2 * r, 2 * r + 10, t, t + 90);
    const expected = bars.slice(r * 20, (r + 5) * 20).filter((b) => b.start < t + 90 && b.end > t);
    expect(range.visible.map((x) => x.bar.id).sort()).toEqual(expected.map((x) => x.id).sort());
  }
});

it('reuses only empty rows at unchanged offsets as stacked pages arrive and leave', () => {
  const rows = ['first', 'stack', 'gap', 'last'].map((id) => ({ id, label: id }));
  const directory = new TimelineDirectory(rows);
  const bar = { id: 'a', label: 'A', row: 'stack', start: 0, end: 2 };
  const late = { ...bar, row: 'last', id: 'z' };
  const before = directory.layout([late]);
  const bars = [bar, { ...bar, id: 'b' }, late];
  const stacked = directory.layout(bars);
  expect(stacked).toEqual(layoutTimeline(rows, bars));
  expect(stacked.tracks[0]).toBe(before.tracks[0]);
  expect(stacked.tracks[2].first).toBe(3);
  expect(before.tracks[2].first).toBe(2);
  expect(stacked.items.get('z')?.lane).toBe(4);
  const after = directory.layout([late]);
  expect(after).toEqual(before);
  expect(stacked.tracks[2].first).toBe(3);
  expect(after.items.has('a')).toBe(false);
  expect(() => directory.layout([{ ...bar, row: 'missing' }])).toThrow();
});
