import { describe, expect, it } from 'vitest';
import { layoutTimeline } from './timeline';
import { indexComparisons } from './comparison';

describe('Read-only timeline comparisons', () => {
  const rows = ['a', 'b'].map((id) => ({ id, label: id }));
  const bars = [
    { row: 'a', id: '1', label: 'early', start: 0, end: 10 },
    { row: 'a', id: '2', label: 'next', start: 10, end: 20 },
    { row: 'a', id: '3', label: 'stacked', start: 5, end: 15 },
    { row: 'b', id: '4', label: 'bottom', start: 20, end: 40 },
  ];
  const layout = layoutTimeline(rows, bars);
  it('maps compact rails back to distant lanes with gaps and out-of-order stacks', () => {
    const directory = Array.from({ length: 5000 }, (_, i) => ({ id: String(i), label: String(i) }));
    const bookings = bars.map((b, i) => ({ ...b, row: i === 3 ? '4999' : '0' }));
    const query = indexComparisons(layoutTimeline(directory, bookings), (b) => b);
    expect(query(2, 5000, 0, 40)).toEqual([]);
    expect(query(4999.5, 5000.1, 0, 40).map((item) => item.lane)).toEqual([5000]);
    expect(query(0, 2, 0, 40).map((item) => item.lane)).toEqual([0, 0, 1]);
  });
  it('keeps just the delayed tail in view and splits overlapping comparisons without moving bookings', () => {
    const query = indexComparisons(layout, (b) => (b.id === '1' ? { start: 4, end: 30 } : b));
    expect(query(0, 1, 25, 28)).toEqual([
      { bar: bars[0], lane: 0, slice: 0, count: 2, start: 4, end: 30 },
    ]);
    expect(query(0, 1, 12, 14).map((i) => i.slice)).toEqual([0, 1]);
    expect(query(1, 1.5, 12, 14).map((i) => i.bar.id)).toEqual(['3']);
    expect(query(1.9, 3, 22, 23).map((i) => i.bar.id)).toEqual(['4']);
    expect(layout.height).toBe(3);
    expect(bars[0].end).toBe(10);
  });
  it('allows missing estimates, earlier arrivals and point marks in empty and partially visible rows', () => {
    const query = indexComparisons(layout, (b) =>
      b.id === '4' ? { start: 3, end: 3 } : undefined,
    );
    expect(query(0, 2, 0, 40)).toEqual([]);
    expect(query(2.5, 4, 0, 4)[0].bar).toBe(bars[3]);
    expect(query(3, 4, 0, 40)).toEqual([]);
    expect(indexComparisons(layoutTimeline([], []), () => undefined)(0, 1, 0, 30)).toEqual([]);
  });
});
