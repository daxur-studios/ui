import { describe, it, expect } from 'vitest';
import { timelineCapacity } from '../../../../ui/src/lib/gantt/capacity';
import { flights, type Segment } from './data';
import { Rotations } from './rotations';
import { DAY } from './time';
import { assess } from './proposal';
import { Dispatch } from './dispatch';

const leg = (id: string) => flights.find((f) => f.id === id)!;
const previous = leg('DX 220'),
  middle = leg('DX 304'),
  next = leg('DX 305');
const wash = { id: 'wash', label: 'Wash', row: previous.row, start: 500, end: 545 };
const broken = [previous, next];
const crossing = { ...leg('DX 104'), start: DAY + 375, end: DAY + 465, id: '1/DX 104' };
const get = (items: Segment[]) => new Rotations(items, [wash], timelineCapacity).gaps.get(next.id);

describe('Aircraft continuity', () => {
  it('checks actual adjacency in time, even across midnight without a dependency', () => {
    const rotation = new Rotations([crossing, leg('DX 208')], [], timelineCapacity);
    expect(rotation.gaps.get(crossing.id)).toMatchObject({
      route: 'BCN → LHR',
      slot: { start: DAY + 230, end: DAY + 360 },
    });
    expect(rotation.mark([])).toEqual([{ from: 'DX 208', to: crossing.id, attention: true }]);
    expect(rotation.mark([{ from: 'DX 208', to: crossing.id }])).toHaveLength(1);
  });
  it('does not bridge unloaded dates between pinned pages or invent missing estimates', () => {
    const later = { ...crossing, start: 2 * DAY + 375, end: 2 * DAY + 465 };
    expect(
      new Rotations([leg('DX 208'), later], [], timelineCapacity, new Set([0, 2])).gaps.size,
    ).toBe(0);
    expect(get([previous, { ...next, route: undefined }])).toMatchObject({
      route: 'LHR → ?',
      slot: undefined,
    });
    expect(
      get([previous, { ...next, route: { from: 'XYZ', to: 'LHR' } }])?.minutes,
    ).toBeUndefined();
  });
  it('respects both margins, maintenance, anonymous holds and touching endpoints but ignores standby', () => {
    const service = { ...leg('MX 04'), row: next.row, start: 625, end: 650 };
    const standby = { ...leg('SB 04'), row: next.row, start: 540, end: 660 };
    expect(get([...broken, service, standby])).toMatchObject({
      slot: { start: 545, end: 625 },
      longest: 80,
    });
    expect(get([...broken, { ...service, start: 624 }])).toMatchObject({
      slot: undefined,
      longest: 79,
    });
    const hold = { ...wash, row: undefined, start: 590, end: 610 };
    expect(
      new Rotations(broken, [wash, hold], timelineCapacity).gaps.get(next.id)?.slot,
    ).toBeUndefined();
  });
  it('reports a new gap on the vacated aircraft even with the next flight hidden and no crew problems', () => {
    const rotations = new Rotations(flights, [wash], timelineCapacity);
    const proposal = {
      before: middle,
      after: { ...middle, row: 'G-AX05' },
      action: 'move' as const,
      related: [],
      groupSize: 1,
    };
    const result = assess(proposal, flights, [], new Dispatch(flights), [], [wash], rotations);
    expect(result.impacts).toContainEqual(
      expect.objectContaining({
        state: 'New',
        gap: expect.objectContaining({ next, slot: { start: 592, end: 672 } }),
      }),
    );
    expect(result.proposal.conflict).toBeTruthy();
    expect(result.clashes.has(previous.id)).toBe(true);
  });
  it('uses the final group, never a half-applied swap', () => {
    const rows = new Set(['G-AX02', 'G-AX04']);
    const group = flights.filter((b) => rows.has(b.row) && b.kind === 'leg');
    const swap = group.map((b) => ({ ...b, row: b.row === 'G-AX02' ? 'G-AX04' : 'G-AX02' }));
    expect(
      new Rotations(group, [], timelineCapacity).compare(swap, new Set(swap.map((b) => b.id))),
    ).toEqual([]);
  });
  it('distinguishes existing gaps from making an unbooked ferry impossible', () => {
    const rotations = new Rotations(broken, [wash], timelineCapacity);
    expect(rotations.compare(broken, new Set())).toEqual([]);
    expect(rotations.compare(broken, new Set([next.id]))[0].state).toBe('Existing');
    expect(
      rotations.compare([previous, { ...next, start: 620 }], new Set([next.id]))[0].state,
    ).toBe('Worse');
    expect(rotations.compare([...broken, middle], new Set([middle.id]))).toEqual([]);
  });
});
