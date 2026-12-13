import { it, expect } from 'vitest';
import { edgeSpeed, marqueeIds } from './gesture';
import { layoutTimeline } from './timeline';

it('ramps edge travel in either direction with a still centre even on narrow plots', () => {
  expect(Math.abs(edgeSpeed(50, 100))).toBe(0);
  expect(Math.abs(edgeSpeed(10, 20))).toBe(0);
  expect(edgeSpeed(-20, 100)).toBe(edgeSpeed(0, 100));
  expect(edgeSpeed(90, 100)).toBe(-edgeSpeed(10, 100));
  expect(edgeSpeed(90, 100)).toBeGreaterThan(edgeSpeed(80, 100));
  expect(edgeSpeed(90, 100)).toBeLessThan(edgeSpeed(110, 100));
  expect(edgeSpeed(1, 0)).toBe(0);
});

const row = { id: 'a', label: 'Lane' };
const item = { ...row, row: 'a', start: 5, end: 50 };
const bars = [item, { ...item, id: 'b', end: 6 }, { ...item, id: 'c', start: 70, end: 70 }];
const { tracks } = layoutTimeline([row], bars);

it('selects short painted bars and centred points, excluding gaps between stacked lanes', () => {
  const hit = (x: number, y: number) => [
    ...marqueeIds(
      tracks,
      {
        start: x,
        end: x + 1,
        top: y,
        bottom: y + 1,
        keep: [],
      },
      76,
      12,
      14,
    ),
  ];
  expect(hit(15, 95)).toEqual(['b']);
  expect(hit(15, 78)).toEqual([]);
  expect(hit(20, 95)).toEqual([]);
  expect(hit(64, 95)).toEqual(['c']);
  expect(hit(75, 95)).toEqual(['c']);
  expect(hit(79, 95)).toEqual([]);
});

it('includes overlapping clips once and preserves additive IDs outside the loaded window', () => {
  const overlay = layoutTimeline([{ ...row, overlap: 'overlay' }], bars);
  expect([
    ...marqueeIds(
      overlay.tracks,
      {
        start: 5,
        end: 9,
        top: 20,
        bottom: 30,
        keep: ['b', 'other'],
      },
      76,
      12,
      14,
    ),
  ]).toEqual(['b', 'other', 'a']);
});
