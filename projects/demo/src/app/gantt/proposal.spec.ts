import { describe, expect, it } from 'vitest';
import { assigned, Dispatch } from './dispatch';
import { connections, flights, type Segment } from './data';
import { alternatives, assess, draftFor, projectDraft } from './proposal';
import { DAY } from './time';

const flight = (code: string) => flights.find((b) => b.code === code)!;
const move = (before: Segment, minutes: number) => ({
  before,
  action: 'move' as const,
  after: { ...before, start: before.start + minutes, end: before.end + minutes },
});
const first = flight('DX 105'),
  next = flight('DX 208');
const published = new Dispatch(flights);
describe('Flight review', () => {
  it('frees old crew times for the whole group and does not veto unrelated published flags', () => {
    const a = flight('DX 304'),
      b = flight('DX 305');
    const joint = { ...move(a, 90), related: [move(b, 90)] };
    expect(assess(joint, flights, connections, published).count).toBe(0);
    expect(
      assess({ ...joint, related: [] }, flights, connections, published).issues[0],
    ).toContainEqual(expect.objectContaining({ text: expect.stringContaining('DX 305') }));
  });
  it('separates an existing pairing from a new double booking, offers only valid crews and never mutates the source', () => {
    const plan = assess({ ...move(first, -40), related: [] }, flights, connections, published);
    expect(plan.issues[0].map((i) => i.existing)).toEqual([true, false]);
    expect(plan.clashes.has('DX 612')).toBe(true);
    const leg = plan.proposal.after;
    const candidates = alternatives(plan.dispatch, leg);
    expect(candidates[0].changed).toBe(1);
    expect(candidates.some((c) => c.changed === 2)).toBe(true);
    for (const { pair } of candidates) {
      expect(plan.dispatch.check(leg, pair)).toEqual([]);
      expect(pair['First officer']).not.toBe('Sam Dale');
    }
    expect(first.crew).toBeUndefined();
    expect(assigned(first)['First officer']).toBe('Sam Dale');
  });
  it('checks two replacements together and invalidates any candidate taken by the first change', () => {
    const a = flight('DX 220');
    const request = { ...move(first, -40), related: [move(a, 0)] };
    const crews = new Map(
      [first, a].map((b) => [b.id, { ...assigned(b), 'First officer': 'Robin Shaw' }]),
    );
    const draft = { ...draftFor(request), crews };
    const check = assess(projectDraft(draft), flights, connections, published);
    expect(
      check.issues.every((list) => list.some((i) => i.text.includes('Robin Shaw · Busy'))),
    ).toBe(true);
    expect(
      alternatives(check.dispatch, check.proposal.after).some(
        (c) => c.pair['First officer'] === 'Robin Shaw',
      ),
    ).toBe(false);
  });
  it('includes only chosen followers, carries exact end deltas once and detects a stale member', () => {
    const draft = { ...draftFor({ ...move(first, 60), related: [] }, [next]), adjustment: 7 };
    const solo = projectDraft(draft);
    expect(solo.related).toHaveLength(0);
    expect(assess(solo, flights, connections, published).blockers.join()).toContain(
      'before DX 208',
    );
    const together = projectDraft({ ...draft, included: new Set([next.id]) });
    expect(together.related[0].after.start).toBe(next.start + 67);
    const refreshed = flights.map((b) => (b === next ? { ...b } : b));
    expect(
      assess(together, refreshed, connections, new Dispatch(refreshed)).blockers.join(),
    ).toContain('Schedule changed');
  });
  it('blocks an invalid resize and a missing endpoint', () => {
    const request = { ...move(first, 0), action: 'end' as const, related: [] };
    request.after.end += DAY;
    const result = assess(
      request,
      flights.filter((b) => b !== next),
      connections,
      published,
    );
    expect(result.blockers.join()).toContain('duration');
    expect(result.blockers.join()).toContain('unavailable');
  });
});
