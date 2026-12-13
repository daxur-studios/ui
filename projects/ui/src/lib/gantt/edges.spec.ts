import { it, expect } from 'vitest';
import { TimelineEdges } from './edges';
import { proposeEdit } from './timeline';

const bar = { id: 'a', row: 'A', start: 0, end: 10, movable: true, resizable: true, label: 'A' };
const second = { ...bar, id: 'b', row: 'B', start: 2, end: 12 };
const edges = new TimelineEdges(
  [
    bar,
    second,
    { ...bar, id: 'c', start: 22, end: 50 },
    { ...second, id: 'd', start: 23, end: 28 },
  ],
  new Set(['a', 'b']),
  0,
  40,
);
const same = (row: string) => row;

it('aligns the closest selected edge, favouring the primary on a tie', () => {
  expect(edges.nearest([bar, second], same, 'move', 10, 3, 5)).toEqual({ time: 23, delta: 11 });
  expect(edges.nearest([bar, second], same, 'move', 11.5, 3, 5)).toEqual({ time: 22, delta: 12 });
  expect(edges.nearest([bar], () => 'B', 'move', 12, 1, 5)).toEqual({ time: 23, delta: 13 });
});
it('ignores moving or clipped edges and respects the radius and minimum duration', () => {
  expect(edges.nearest([bar], same, 'move', 1, 2, 5)).toBeUndefined();
  expect(edges.nearest([bar], same, 'move', 40, 3, 5)).toBeUndefined();
  expect(edges.nearest([bar], same, 'move', 9, 2, 5)).toBeUndefined();
  expect(edges.nearest([bar], same, 'start', 22, 3, 5)).toBeUndefined();
  expect(edges.nearest([bar], same, 'end', 13, 3, 5)).toEqual({ time: 22, delta: 12 });
  expect(proposeEdit(bar, 'end', 12, 5, 'A', true)?.after.end).toBe(22);
});
