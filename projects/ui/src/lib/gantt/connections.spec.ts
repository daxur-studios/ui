import { describe, expect, it } from 'vitest';
import { TimelineConnections } from './connections';
import { proposeEdit } from './timeline';

/** Include a custom field and an off-grid time to catch lossy copies and re-snapping. */
function bar(id: string, start: number, movable = true) {
  return { id, start, end: start + 10, row: id, label: id, movable, resizable: true, code: 'x' };
}
const a = bar('A', 0),
  b = bar('B', 12),
  c = bar('C', 14),
  d = bar('D', 26);
const graph = new TimelineConnections([
  { from: 'A', to: 'B' },
  { from: 'A', to: 'C' },
  { from: 'B', to: 'D' },
  { from: 'C', to: 'D' },
]);
const lookup = (id: string) => [a, b, c, d].find((item) => item.id === id);
const move = proposeEdit(a, 'move', 6, 5, 'other')!;

describe('Connected edits', () => {
  it('leaves visual links unconstrained and checks outgoing edges in validate mode', () => {
    expect(graph.plan(move, 'visual', lookup)).toEqual({ ...move, related: [] });
    expect(graph.plan(move, 'validate', lookup).conflict).toEqual({ reason: 'order', id: 'B' });
  });
  it('shifts a diamond once and preserves every original gap, track and field', () => {
    const result = graph.plan(move, 'ripple', lookup);
    expect(result.conflict).toBeUndefined();
    expect(result.related).toHaveLength(3);
    expect(result.after.row).toBe('other');
    for (const { before, after } of result.related) {
      expect(before).toBe(lookup(before.id));
      expect(after).toEqual({ ...before, start: before.start + 5, end: before.end + 5 });
    }
    expect(d.start).toBe(26);
  });
  it('moves later cuts backwards on shortening, with no ripple on a start trim or row-only move', () => {
    const plan = (action: 'start' | 'end' | 'move', delta: number) =>
      graph.plan(proposeEdit(a, action, delta, 1, 'other')!, 'ripple', lookup);
    expect(plan('end', -2).related.find((e) => e.before === d)?.after.start).toBe(24);
    expect(plan('start', 2).related).toEqual([]);
    expect(plan('move', 0).related).toEqual([]);
  });
  it('blocks a collision with a second, independent predecessor', () => {
    const edit = proposeEdit(b, 'move', -3, 1)!;
    const graph = new TimelineConnections([
      { from: 'B', to: 'D' },
      { from: 'C', to: 'D' },
    ]);
    expect(graph.plan(edit, 'ripple', lookup)).toMatchObject({
      related: [],
      conflict: { reason: 'order', id: 'C' },
    });
  });
  it('never exposes a partial edit on unloaded, locked or cyclic dependencies', () => {
    for (const blocked of [undefined, bar('D', 26, false)]) {
      const result = graph.plan(move, 'ripple', (id) => (id === 'D' ? blocked : lookup(id)));
      expect(result.related).toEqual([]);
      expect(result.conflict).toEqual({ reason: blocked ? 'locked' : 'missing', id: 'D' });
    }
    const loop = new TimelineConnections([
      { from: 'A', to: 'B' },
      { from: 'B', to: 'C' },
      { from: 'C', to: 'B' },
    ]);
    expect(loop.plan(move, 'ripple', lookup)).toMatchObject({
      related: [],
      conflict: { reason: 'cycle', id: 'B' },
    });
  });
  it('traverses long sequences without recursion', () => {
    const count = 20000;
    const chain = new TimelineConnections(
      Array.from({ length: count }, (_, i) => ({ from: String(i), to: String(i + 1) })),
    );
    const get = (id: string) => bar(id, Number(id) * 10);
    const plan = chain.plan(proposeEdit(get('0'), 'move', 1, 1)!, 'ripple', get);
    expect(plan.related).toHaveLength(count);
    expect(plan.related.at(-1)?.after.start).toBe(count * 10 + 1);
  });
});

describe('Group moves', () => {
  const group = { ids: ['A', 'B', 'A'], destination: (row: string) => row + '+' };
  it('shifts selected rows, even for visual links, and preserves off-grid times', () => {
    const result = graph.plan(move, 'visual', lookup, group);
    expect(result.groupSize).toBe(2);
    expect(result.related).toEqual([
      { before: b, after: { ...b, row: 'B+', start: 17, end: 27 }, action: 'move' },
    ]);
  });
  it('moves a selected descendant and a shared follower exactly once', () => {
    const result = graph.plan(move, 'ripple', lookup, group);
    expect(result.conflict).toBeUndefined();
    expect(result.related.map((e) => [e.after.id, e.after.row, e.after.start]).sort()).toEqual([
      ['B', 'B+', 17],
      ['C', 'C', 19],
      ['D', 'D', 31],
    ]);
    const reverse = graph.plan(proposeEdit(b, 'move', 5, 5)!, 'ripple', lookup, group);
    expect(reverse.related.map((e) => e.after.id).sort()).toEqual(['A', 'C', 'D']);
  });
  it('checks every final position in validate mode and detects cycles across roots', () => {
    const both = { ...group, ids: ['A', 'B', 'C', 'D'] };
    expect(graph.plan(move, 'validate', lookup, both).conflict).toBeUndefined();
    expect(graph.plan(move, 'validate', lookup, group).conflict?.reason).toBe('order');
    const loop = new TimelineConnections([
      { from: 'A', to: 'B' },
      { from: 'B', to: 'A' },
    ]);
    expect(loop.plan(move, 'ripple', lookup, group).conflict?.reason).toBe('cycle');
  });
  it('fails closed for a missing, locked or out-of-range member and ignores selection for trims', () => {
    for (const [reason, member] of [
      ['missing', undefined],
      ['locked', bar('B', 12, false)],
      ['row', b],
    ] as const) {
      expect(
        graph.plan(move, 'visual', () => member, { ...group, destination: () => undefined }),
      ).toMatchObject({
        related: [],
        conflict: { id: 'B', reason },
      });
    }
    expect(graph.plan(proposeEdit(a, 'end', 1, 1)!, 'visual', lookup, group).related).toEqual([]);
  });
});
