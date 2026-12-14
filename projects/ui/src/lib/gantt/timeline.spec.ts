import { describe, expect, it } from 'vitest';
import { adjacentBooking } from './navigation';
import { layoutTimeline, proposeEdit, queryTimeline, type TimelineBar } from './timeline';

/** Test fixtures use integer frames to avoid coupling to a calendar or UTC. */
const track = { id: 'track', label: 'Track' };
function clip(start: number, end: number, id = String(start)): TimelineBar {
  return { id, start, end, row: track.id, label: 'Clip ' + id, movable: true, resizable: true };
}
describe('Timeline layout', () => {
  it('packs deterministically to peak occupancy including nested and touching intervals', () => {
    const bars = [clip(3, 9), clip(0, 4), clip(4, 8), clip(2, 6), clip(8, 12), clip(10, 12)];
    const layout = layoutTimeline([track], bars);
    expect(layout.height).toBe(3);
    expect(layout.tracks).toEqual(layoutTimeline([track], [...bars].reverse()).tracks);
    expect(layout.items.get('0')!.lane).toBe(layout.items.get('4')!.lane);
    expect(bars[0].start).toBe(3);
  });
  it('matches a brute-force peak count and never overlaps within a lane', () => {
    const bars = Array.from({ length: 450 }, (_, i) =>
      clip(i % 100, (i % 100) + 1 + (i % 17), String(i)),
    );
    const result = layoutTimeline([track], bars);
    const peak = Math.max(
      ...bars.map(({ start }) => bars.filter((b) => b.start <= start && start < b.end).length),
    );
    expect(result.height).toBe(peak);
    for (const lane of result.tracks[0].lanes)
      expect(lane.every((item, i) => !i || item.bar.start >= lane[i - 1].bar.end)).toBe(true);
  });
  it('keeps long overlays under shorter clips, including a point exactly on the boundary', () => {
    const { tracks, height } = layoutTimeline(
      [{ ...track, overlap: 'overlay' }],
      [clip(0, 100), clip(2, 4), clip(6, 8), clip(42, 42)],
    );
    expect(height).toBe(1);
    expect(queryTimeline(tracks, 0, 1, 42, 44).visible.map((i) => i.bar.id)).toEqual(['0', '42']);
  });
  it('drops durations touching the viewport but keeps boundary markers', () => {
    const { tracks } = layoutTimeline(
      [{ ...track, overlap: 'overlay' }],
      [clip(-10, 0), clip(0, 0, 'left'), clip(1, 9, 'inside'), clip(10, 10, 'right'), clip(10, 15)],
    );
    expect(queryTimeline(tracks, 0, 1, 0, 10).visible.map((i) => i.bar.id)).toEqual([
      'left',
      'inside',
      'right',
    ]);
  });
  it('only returns the visible rows and times from a hundred thousand bars', () => {
    const rows = Array.from({ length: 1000 }, (_, i) => ({ ...track, id: 'r' + i }));
    const bars = rows.flatMap((row) =>
      Array.from({ length: 100 }, (_, i) => ({
        ...clip(i * 10, i * 10 + 5, row.id + '-' + i),
        row: row.id,
      })),
    );
    const result = layoutTimeline(rows, bars);
    const window = queryTimeline(result.tracks, 678, 680, 512, 524);
    expect(window.visible.map((i) => i.bar.id)).toEqual([
      'r678-51',
      'r678-52',
      'r679-51',
      'r679-52',
    ]);
    expect(adjacentBooking(result.tracks, window.visible[2], 1, 512, 524)?.id).toBe('r680-51');
    expect(window.firstRow).toBe(678);
    expect(window.lastRow).toBe(679);
    expect(queryTimeline(result.tracks, 0, 2, -100, -20).visible).toEqual([]);
  });
  it('walks all stacked lanes in both directions without dropping the last overlap', () => {
    const stack = Array.from({ length: 1000 }, (_, i) => clip(i, 2000 - i));
    const { tracks, items } = layoutTimeline([track], stack);
    const move = (i: number, direction: 1 | -1) =>
      adjacentBooking(tracks, items.get(String(i))!, direction, 990, 1010);
    for (let i = 1; i < stack.length; i++) {
      expect(move(i - 1, 1)).toBe(stack[i]);
      expect(move(i, -1)).toBe(stack[i - 1]);
    }
    expect(move(0, -1)).toBeUndefined();
    expect(move(stack.length - 1, 1)).toBeUndefined();
  });
  it('skips empty and out-of-time rows, retains boundary markers and sees long overlays', () => {
    const rows = ['a', 'b', 'c', 'd', 'e'].map((id) => ({
      ...track,
      id,
      overlap: 'overlay' as const,
    }));
    const { tracks, items } = layoutTimeline(rows, [
      { ...clip(0, 200, 'source'), row: 'a' },
      { ...clip(5, 10), row: 'c' },
      { ...clip(20, 40), row: 'c' },
      { ...clip(20, 20, 'point'), row: 'd' },
      { ...clip(0, 50, 'long'), row: 'e' },
      { ...clip(11, 12), row: 'e' },
    ]);
    const move = (id: string) => adjacentBooking(tracks, items.get(id)!, 1, 10, 20);
    expect(move('source')?.id).toBe('point');
    expect(move('point')?.id).toBe('long');
  });
  it('rejects ambiguous identities, unknown rows and malformed intervals', () => {
    expect(() => layoutTimeline([track, track], [])).toThrow();
    expect(() => layoutTimeline([], [clip(0, 1)])).toThrow();
    expect(() => layoutTimeline([track], [clip(1, 2), clip(1, 5)])).toThrow();
    expect(() => layoutTimeline([track], [clip(4, 3)])).toThrow();
    expect(() => layoutTimeline([track], [clip(1, NaN)])).toThrow();
  });
});
describe('Edit proposals', () => {
  it('preserves duration, metadata, phase and the source on cross-track moves', () => {
    const before = { ...clip(7, 63), rate: 25 };
    expect(proposeEdit(before, 'move', -12, 5, 'other')?.after).toEqual({
      ...before,
      row: 'other',
      start: -3,
      end: 53,
    });
    expect(before.start).toBe(7);
  });
  it('clamps trims at the opposite edge, keeps short clips and respects locks', () => {
    const before = clip(0, 20);
    expect(proposeEdit(before, 'start', 45, 5)?.after.start).toBe(15);
    expect(proposeEdit(before, 'end', -45, 5)?.after.end).toBe(5);
    expect(proposeEdit(clip(0, 2), 'start', 5, 5)?.after.start).toBe(0);
    expect(proposeEdit({ ...before, movable: false }, 'move', 5, 5)).toBeNull();
    expect(proposeEdit({ ...before, resizable: false }, 'end', 5, 5)).toBeNull();
    expect(proposeEdit(clip(1, 1), 'start', 1, 1)).toBeNull();
    expect(proposeEdit(before, 'move', 1, 0)).toBeNull();
  });
});
