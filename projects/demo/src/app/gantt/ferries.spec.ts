import { describe, expect, it } from 'vitest';
import { timelineCapacity } from '../../../../ui/src/lib/gantt/capacity';
import { flights, type Segment } from './data';
import { Dispatch, type Pair } from './dispatch';
import { FlightStore, competingHold } from './flight-store';
import { addFerry, alternatives, assess, draftFor, projectDraft, type Draft } from './proposal';
import { Rotations } from './rotations';
import { DAY } from './time';
import { operations } from './operations';

const flight = (code: string) => flights.find((b) => b.code === code)!;
const at = (b: Segment, delta: number) => ({ ...b, start: b.start + delta, end: b.end + delta });
const before = flight('DX 220');
const previous = { ...at(flight('DX 305'), -DAY), id: '-1/DX 305' };
const bars = [previous, ...flights];
const crew = { Captain: 'Lea King', 'First officer': 'Gus Bell' };
const relief = { Captain: 'Kai Wells', 'First officer': 'Robin Shaw' };
const request = {
  before,
  after: { ...at(before, 10), crew },
  action: 'move' as const,
  related: [],
};
const initial = draftFor(request);
function check(draft: Draft, source = bars, locations = false) {
  return assess(
    projectDraft(draft),
    source,
    [],
    new Dispatch(source, undefined, locations),
    [],
    [],
    new Rotations(source, [], timelineCapacity),
    draft,
  );
}
function staff(draft: Draft, pair: Pair) {
  return { ...draft, ferries: draft.ferries.map((f) => ({ ...f, leg: { ...f.leg, crew: pair } })) };
}
const gap = check(initial).impacts[0].gap;
const pending = addFerry(initial, gap);

describe('Staffed aircraft positioning', () => {
  it('does not borrow crew or change the other branch when inserting the same gap twice', () => {
    expect(gap.route).toBe('LHR → EDI');
    expect(gap.slot).toEqual({ start: 325, end: 405 });
    expect(addFerry(pending, gap)).toBe(pending);
    const plan = check(pending);
    expect(plan.blockers).toEqual(['PF 1-1 · Choose a crew pair']);
    expect(plan.impacts).toHaveLength(0);
    expect(plan.schedule).toHaveLength(bars.length + 1);
    expect(check(initial).schedule).toHaveLength(bars.length);
    expect(check(initial).impacts).toHaveLength(1);
    expect(operations(plan.additions[0], false).pending.length).toBeGreaterThan(0);
  });
  it('saves an independent occurrence with the move exactly once even if the response is lost', () => {
    const store = new FlightStore();
    const draft = staff(pending, crew);
    expect(check(draft).count).toBe(0);
    expect(store.commit(1, 0, true, () => check(draft))).toBe('confirmed');
    expect(store.snapshot.edits.get('PF 1-1')).toMatchObject({
      crew,
      positioning: true,
      inserted: true,
    });
    expect(store.snapshot.edits.get(before.id)).toMatchObject(request.after);
    expect(store.commit(1, 0, true, () => check(initial))).toBe('confirmed');
    expect(store.snapshot.version).toBe(1);
    expect(store.undo(1)?.edits.size).toBe(0);
    expect(store.snapshot.canUndo).toBe(false);
  });
  it('refuses a changed connection or competing reservation rather than quietly relocating it', () => {
    const draft = staff(pending, crew);
    const plan = check(draft);
    const hold = competingHold(plan, 0)!;
    expect(hold).toMatchObject(gap.slot!);
    const result = assess(
      projectDraft(draft),
      bars,
      [],
      new Dispatch(bars),
      [],
      [hold],
      new Rotations(bars, [hold], timelineCapacity),
      draft,
    );
    expect(result.additions).toHaveLength(0);
    expect(result.blockers.join()).toContain('slot changed');
    expect(check({ ...draft, adjustment: 5 }).blockers.join()).toContain('slot changed');
    const store = new FlightStore();
    expect(store.commit(1, 0, true, () => result)).toBe('rejected');
    expect(store.snapshot.edits.size).toBe(0);
  });
  it('checks actual sign-on stations and busy people including filtered flights', () => {
    const hidden = { ...at(flight('DX 304'), -240), id: 'hidden', row: 'G-AX08' };
    const result = check(staff(pending, crew), [...bars, hidden]);
    expect(result.blockers.join()).toContain('Busy · DX 304');
    expect(result.clashes.has(hidden.id)).toBe(true);
    const local = check(pending, bars, true);
    const options = alternatives(local.dispatch, local.additions[0]);
    expect(options.some((c) => c.pair.Captain === crew.Captain)).toBe(false);
    expect(
      options.some(
        (c) =>
          c.pair.Captain === relief.Captain && c.pair['First officer'] === relief['First officer'],
      ),
    ).toBe(true);
    expect(check(staff(pending, relief), bars, true).count).toBe(0);
  });
  it('rechecks two new ferries against one another and rejects the entire group on a crew collision', () => {
    const other = { ...flight('DX 104'), movable: true };
    const inbound = { ...at(flight('DX 208'), -DAY), id: '-1/DX 208' };
    const source = [...bars.filter((f) => f.id !== other.id), other, inbound];
    const group = draftFor({
      ...request,
      related: [{ before: other, after: other, action: 'move' }],
    });
    const second = check(group, source).impacts.find((i) => i.gap.next.id === other.id)!.gap;
    const both = staff(addFerry(addFerry(group, gap), second), relief);
    const result = check(both, source);
    expect(result.additions).toHaveLength(2);
    expect(result.blockers.join()).toContain('Busy · PF 1-2');
    expect(result.blockers.join()).toContain('Busy · PF 1-1');
    expect(new FlightStore().commit(1, 0, true, () => result)).toBe('rejected');
    const resolved = { ...both, ferries: [staff(pending, crew).ferries[0], both.ferries[1]] };
    expect(check(resolved, source).count).toBe(0);
  });
});
