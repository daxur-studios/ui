import { describe, expect, it, vi } from 'vitest';
import { flights, connections } from './data';
import { Dispatch } from './dispatch';
import { competingHold, FlightStore } from './flight-store';
import { assess, draftFor, refreshDraft, projectDraft } from './proposal';

const before = flights.find((bar) => bar.code === 'DX 304')!;
const after = { ...before, start: before.start + 20, end: before.end + 20 };
const request = { before, action: 'move' as const, after, related: [] };
const validate = () => assess(request, flights, connections, new Dispatch(flights));

describe('Simulated flight service', () => {
  it('recovers a lost response without repeating checks, changing the version or adding undo', () => {
    const store = new FlightStore();
    const check = vi.fn(validate);
    const original = store.snapshot;
    expect(store.commit(1, original.version, true, check)).toBe('confirmed');
    const confirmed = store.snapshot;
    expect(original.edits.size).toBe(0);
    expect(store.receipt(1)).toBe('confirmed');
    expect(store.commit(1, original.version, true, check)).toBe('confirmed');
    expect(check).toHaveBeenCalledTimes(1);
    expect(store.snapshot).toBe(confirmed);
    expect(store.undo(original.version)).toBeUndefined();
    expect(store.undo(confirmed.version)?.canUndo).toBe(false);
    expect(store.commit(1, original.version, true, check)).toBe('confirmed');
    expect(store.snapshot.edits.size).toBe(0);
  });

  it('rejects changed permissions, validation failures and outdated commands atomically', () => {
    const store = new FlightStore();
    const original = store.snapshot;
    expect(store.commit(1, original.version, false, validate)).toBe('rejected');
    expect(store.commit(2, original.version, true, () => ({ ...validate(), count: 1 }))).toBe(
      'rejected',
    );
    expect(store.snapshot).toBe(original);
    store.save([after]);
    const newer = store.refresh({ ...after, end: after.end + 5 });
    expect(store.commit(3, original.version, true, validate)).toBe('stale');
    expect(store.undo(newer.version)).toBeUndefined();
    expect(store.snapshot).toBe(newer);
  });

  it('only reserves the previously free part of the requested slot', () => {
    const plan = validate();
    const hold = competingHold(plan, 0)!;
    expect(hold).toMatchObject({ start: before.end, end: after.end, row: before.row });
    expect(competingHold({ ...plan, closures: [hold] }, 1)).toBeUndefined();
  });

  it('keeps the chosen edge on refresh and never revives a missing or locked item', () => {
    const draft = { ...draftFor({ ...request, action: 'end' as const }), adjustment: 3 };
    expect(refreshDraft(draft, [], 1)).toBeNull();
    const latest = { ...before, start: before.start + 5, resizable: false };
    const updated = projectDraft(refreshDraft(draft, [latest], 1)!);
    expect(updated.after).toMatchObject({ start: latest.start, end: after.end + 3 });
    expect(assess(updated, [latest], [], new Dispatch([latest])).blockers.join()).toContain(
      'Locked',
    );
  });
});
