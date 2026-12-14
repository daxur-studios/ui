import { describe, expect, it } from 'vitest';
import { TimelineAvailability } from '../../../../ui/src/lib/gantt/availability';
import { timelineCapacity } from '../../../../ui/src/lib/gantt/capacity';
import { connections, flights, type Segment } from './data';
import { Dispatch } from './dispatch';
import { assess, draftFor, occupiesAircraft, projectDraft, type Draft } from './proposal';
import { findSchedules, rank, searchable } from './schedule-options';
import { Rotations } from './rotations';
import { DAY } from './time';

const flight = (code: string) => flights.find((b) => b.id === code)!;
const shift = (b: Segment, delay: number) => ({ ...b, start: b.start + delay, end: b.end + delay });
const source = [-1, 0, 1].flatMap((day) =>
  flights.map((b) => (day ? { ...shift(b, day * DAY), id: day + '/' + b.id } : b)),
);
const wash = { id: 'wash', label: 'Wash', row: 'G-AX02', start: 500, end: 545 };
const move = (before: Segment, start: number) =>
  draftFor({ before, after: shift(before, start - before.start), action: 'move', related: [] });
const request = move(flight('DX 220'), 390);
function checker(locations = true, bars = source) {
  const dispatch = new Dispatch(bars, undefined, locations);
  const slots = new TimelineAvailability(bars, [wash], occupiesAircraft);
  const rotations = new Rotations(bars, [wash], timelineCapacity);
  return (draft: Draft) => {
    const proposal = projectDraft(draft);
    return assess(
      proposal,
      bars,
      connections,
      dispatch,
      [...slots.conflicts(proposal)],
      [wash],
      rotations,
      draft,
    );
  };
}
const check = checker();

describe('Ranked flight alternatives', () => {
  it('ranks ferry minutes, seat replacements, delay and changed aircraft in order', () => {
    const option = {
      draft: request,
      start: 390,
      row: 'G-AX02',
      minutes: 0,
      swaps: 0,
      delay: 0,
      changes: 0,
    };
    const list = [
      { ...option, minutes: 80 },
      { ...option, swaps: 2 },
      { ...option, delay: 60 },
      { ...option, changes: 2 },
      option,
    ];
    expect([...list].sort(rank)).toEqual(list.reverse());
  });
  it('finds staffed positioning, keeps the draft and rejects the later wash overlap', async () => {
    const options = await findSchedules(request, check(request), check);
    expect(options.map((o) => o.start)).toEqual([390, 405, 420]);
    for (const o of options) {
      expect(o).toMatchObject({ row: 'G-AX02', minutes: 80, swaps: 1, changes: 0 });
      const plan = check(o.draft);
      expect(plan.count).toBe(0);
      expect(plan.impacts).toHaveLength(0);
      expect(plan.additions[0].crew).toEqual({
        Captain: 'Kai Wells',
        'First officer': 'Robin Shaw',
      });
    }
    expect(request.crews.size).toBe(0);
    expect(request.ferries).toEqual([]);
    expect(searchable(options[0].draft, check(options[0].draft))).toBe(false);
  });
  it('keeps explicit seats fixed and checks commitments outside the displayed aircraft', async () => {
    const id = request.request.before.id;
    const fixed = {
      ...request,
      crews: new Map([[id, { Captain: 'Lea King', 'First officer': 'Noor Hill' }]]),
    };
    expect(await findSchedules(fixed, check(fixed), check)).toEqual([]);
    const hidden = {
      ...flight('DX 105'),
      id: 'hidden',
      start: 310,
      end: 415,
      row: 'G-AX08',
      crew: { Captain: 'Kai Wells', 'First officer': 'Robin Shaw' },
    };
    const busy = checker(true, [...source, hidden]);
    expect(await findSchedules(request, busy(request), busy)).toEqual([]);
  });
  it('keeps explicitly included legs together and omits both the unchanged plan and a dropped follower', async () => {
    const first = flight('DX 304'),
      second = flight('DX 305');
    const base = {
      ...move(first, first.start - 15),
      followers: [second],
      included: new Set([second.id]),
    };
    const evaluate = checker(false);
    const options = await findSchedules(base, evaluate(base), evaluate);
    expect(options.length).toBeGreaterThan(0);
    for (const o of options) {
      const plan = evaluate(o.draft);
      expect(plan.edits.map((e) => e.after.start)).toEqual([
        o.start,
        o.start + second.start - first.start,
      ]);
      expect(plan.count).toBe(0);
      expect(o.delay).not.toBe(15);
      expect(
        o.start !== first.start - 15 || o.row !== first.row || o.minutes > 0 || o.swaps > 0,
      ).toBe(true);
    }
  });
  it('keeps a distinct aircraft option with staffed return positioning visible', async () => {
    const first = flight('DX 304'),
      second = flight('DX 305');
    const base = { ...move(first, 690), followers: [second], included: new Set([second.id]) };
    const evaluate = checker(false);
    const options = await findSchedules(base, evaluate(base), evaluate);
    expect(options[0]).toMatchObject({
      row: first.row,
      minutes: 80,
      swaps: 0,
      changes: 0,
      delay: 0,
    });
    const swap = options.find((o) => o.row === 'G-AX04')!;
    expect(swap).toMatchObject({ delay: 0, minutes: 250, changes: 2, swaps: 4 });
    expect(evaluate(swap.draft).count).toBe(0);
    expect(swap.draft.ferries).toHaveLength(3);
  });
  it('abandons invalidated searches and never auto-reassigns a mixed group', async () => {
    expect(
      await findSchedules(
        request,
        check(request),
        () => {
          throw Error('stale');
        },
        () => false,
      ),
    ).toEqual([]);
    const mixed = {
      ...request,
      request: { ...request.request, related: [move(flight('DX 105'), 510).request] },
    };
    expect(searchable(mixed, check(mixed))).toBe(false);
  });
});
