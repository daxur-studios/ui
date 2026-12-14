import { describe, expect, it } from 'vitest';
import { TimelineAvailability } from './availability';
import type { TimelineBar } from './timeline';

function bar(id: string, start: number, end: number, row = 'A'): TimelineBar {
  return { id, label: id, start, end, row };
}
function move(before: TimelineBar, start: number, row = before.row) {
  return {
    before,
    after: { ...before, row, start, end: start + before.end - before.start },
    action: 'move' as const,
  };
}
const a = bar('a', 0, 10),
  b = bar('b', 10, 20),
  c = bar('c', 30, 40, 'B');
const service = { id: 'wash', label: 'Wash', row: 'A', start: 20, end: 30 };
const closed = { id: 'all', label: 'Closed', start: 40, end: 50 };

describe('Timeline availability', () => {
  it('allows stacking by default and checks real intervals independently of visual widths', () => {
    const edit = { ...move(a, 1), related: [] };
    expect(new TimelineAvailability([a, b]).conflict(edit)).toBeUndefined();
    const index = new TimelineAvailability([a, b], [], 'block');
    expect(index.conflict(edit)).toEqual({
      reason: 'collision',
      id: 'b',
      movingId: 'a',
      start: 10,
      end: 11,
    });
    expect(index.conflict({ ...move(a, 20), related: [] })).toBeUndefined();
    expect(index.conflict({ ...move(a, 1, 'B'), related: [] })).toBeUndefined();
  });
  it('vacates all sources but still checks destinations against one another', () => {
    const index = new TimelineAvailability([a, b, c], [], 'block');
    expect(index.conflict({ ...move(a, 10), related: [move(b, 0)] })).toBeUndefined();
    expect(index.conflict({ ...move(a, 25, 'B'), related: [move(c, 31)] })).toEqual({
      reason: 'collision',
      id: 'a',
      movingId: 'c',
      start: 31,
      end: 35,
    });
  });
  it('finds a hidden follower entering a row closure or a global closure', () => {
    const index = new TimelineAvailability([a, b, c], [service, closed]);
    expect(index.conflict({ ...move(a, 5), related: [move(b, 11)] })).toEqual({
      reason: 'unavailable',
      id: 'wash',
      movingId: 'b',
      closure: service,
      start: 20,
      end: 21,
    });
    expect(index.conflict({ ...move(a, 10), related: [move(c, 20)] })).toBeUndefined();
    expect(index.conflict({ ...move(a, 10), related: [move(c, 31)] })).toMatchObject({
      id: 'all',
      movingId: 'c',
    });
    expect([...index.closures('A', 30, 40)]).toEqual([]);
    expect([...index.closures(undefined, 39, 41)]).toEqual([closed]);
  });
  it('lets cues coincide with bookings but observes closure boundaries exactly', () => {
    const cue = bar('cue', 3, 3);
    const index = new TimelineAvailability([cue, a], [service], 'block');
    expect(index.conflict({ ...move(a, 1), related: [] })).toBeUndefined();
    expect(index.conflict({ ...move(cue, 8), related: [] })).toBeUndefined();
    expect(index.conflict({ ...move(cue, 20), related: [] })).toMatchObject({ id: 'wash' });
    expect(index.conflict({ ...move(cue, 30), related: [] })).toBeUndefined();
  });
  it('checks all lanes, including long bars under later overlays, with a custom predicate', () => {
    const long = bar('long', 0, 100);
    const index = new TimelineAvailability(
      [a, b, long, c],
      [],
      (x, y) => x.id !== 'b' && y.id !== 'b',
    );
    expect(index.conflict({ ...move(c, 90, 'A'), related: [] })).toMatchObject({ id: 'long' });
    expect(index.conflict({ ...move(b, 90), related: [] })).toBeUndefined();
  });
  it('reports each closure and pair once across a whole draft, while preserving first-hit behaviour', () => {
    const index = new TimelineAvailability([a, b, c], [service, closed], 'block');
    const proposal = { ...move(a, 15), related: [move(c, 18, 'A')] };
    const all = [...index.conflicts(proposal)];
    expect(index.conflict(proposal)).toEqual(all[0]);
    expect(all.map((hit) => [hit.movingId, hit.id])).toEqual([
      ['a', 'wash'],
      ['a', 'b'],
      ['c', 'wash'],
      ['c', 'b'],
      ['c', 'a'],
    ]);
  });
  it('rejects duplicate or malformed closures', () => {
    expect(() => new TimelineAvailability([], [service, service])).toThrow(/wash/);
    for (const end of [20, 10, NaN, Infinity])
      expect(() => new TimelineAvailability([], [{ ...service, end }])).toThrow(/wash/);
  });
  it('queries a local interval in a large schedule without testing unrelated pairs', () => {
    let calls = 0;
    const rows = Array.from({ length: 50000 }, (_, i) => bar(String(i), i * 10, i * 10 + 5));
    const index = new TimelineAvailability(rows, [], () => {
      calls++;
      return false;
    });
    expect(index.conflict({ ...move(a, 450000), related: [] })).toBeUndefined();
    expect(calls).toBe(1);
  });
});
