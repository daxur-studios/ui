import type { TimelineAvailabilityConflict } from './availability';
import type { TimelineBar, TimelineEdit, TimelineLink } from './timeline';

/** Arrows alone, ordered endpoints, or ordered endpoints with a linked time shift. */
export type TimelineLinkMode = 'visual' | 'validate' | 'ripple';

/** Identify the blocking bar so the host can explain a rejected pointer or keyboard edit. */
interface ConnectionConflict {
  reason: 'locked' | 'missing' | 'cycle' | 'order' | 'row' | 'filtered' | 'rejected';
  id: string;
}

/** First failed connection, availability check or application veto. */
export type TimelineConflict = ConnectionConflict | TimelineAvailabilityConflict;

/** The primary edit and all its dependent moves form one indivisible operation. */
export interface TimelineProposal<T extends TimelineBar = TimelineBar> extends TimelineEdit<T> {
  readonly related: readonly TimelineEdit<T>[];
  /** Number of explicitly moved bars, including the primary, for multi-bar moves. */
  readonly groupSize?: number;
  /** Exact neighbouring edge used in place of the grid during a pointer edit. */
  readonly snapTime?: number;
  readonly conflict?: TimelineConflict;
}

/** Translate selected rows as a unit. An undefined destination rejects the drop. */
export interface TimelineGroup {
  ids: readonly string[];
  destination: (row: string) => string | undefined;
}

/** Index once per link set. Pointer updates visit only the affected portion of the graph. */
export class TimelineConnections {
  private readonly edges = new Map<string, TimelineLink[]>();

  constructor(links: readonly TimelineLink[]) {
    for (const link of links) {
      for (const id of new Set([link.from, link.to])) {
        const bucket = this.edges.get(id) ?? [];
        bucket.push(link);
        this.edges.set(id, bucket);
      }
    }
  }

  /** Incoming and outgoing links also support drawing only the visible connections. */
  adjacent(id: string): readonly TimelineLink[] {
    return this.edges.get(id) ?? [];
  }

  /** Walk each reachable node once, including shared successors of selected bars.
   * The same reachability set excludes moving targets from magnetic alignment.
   */
  downstream(roots: readonly string[]) {
    const visited = new Set<string>();
    const active = new Set<string>();
    for (const root of roots) {
      if (visited.has(root)) continue;
      const stack = [{ id: root, index: 0 }];
      active.add(root);
      visited.add(root);
      while (stack.length) {
        const parent = stack[stack.length - 1];
        const edge = this.adjacent(parent.id)[parent.index++];
        if (!edge) {
          stack.pop();
          active.delete(parent.id);
          continue;
        }
        if (edge.from !== parent.id) continue;
        if (active.has(edge.to)) return { visited, cycle: edge.to };
        if (visited.has(edge.to)) continue;
        visited.add(edge.to);
        active.add(edge.to);
        stack.push({ id: edge.to, index: 0 });
      }
    }
    return { visited };
  }

  /** Carry the end delta forward once per descendant, preserving gaps and track assignments.
   * The caller supplies its own loaded-bar index. Unresolved constraints fail closed.
   */
  plan<T extends TimelineBar>(
    edit: TimelineEdit<T>,
    mode: TimelineLinkMode,
    lookup: (id: string) => T | undefined,
    group?: TimelineGroup,
  ): TimelineProposal<T> {
    const related: TimelineEdit<T>[] = [];
    const blocked = (reason: ConnectionConflict['reason'], id: string) => ({
      ...edit,
      related: [],
      conflict: { reason, id },
    });
    const delta = edit.after.end - edit.before.end;
    const proposed = new Map([[edit.before.id, edit.after]]);

    if (group && edit.action === 'move' && group.ids.includes(edit.before.id)) {
      for (const id of group.ids) {
        if (proposed.has(id)) continue;
        const before = lookup(id);
        if (!before) return blocked('missing', id);
        if (!before.movable) return blocked('locked', id);
        const row = group.destination(before.row);
        if (row === undefined) return blocked('row', id);
        const after = { ...before, row, start: before.start + delta, end: before.end + delta };
        related.push({ before, after, action: 'move' });
        proposed.set(id, after);
      }
    }
    const result =
      proposed.size > 1 ? { ...edit, related, groupSize: proposed.size } : { ...edit, related };
    if (mode === 'visual') return result;
    if (mode === 'ripple' && delta !== 0) {
      const { visited, cycle } = this.downstream([...proposed.keys()]);
      if (cycle !== undefined) return blocked('cycle', cycle);
      for (const id of visited) {
        if (proposed.has(id)) continue;
        const before = lookup(id);
        if (!before) return blocked('missing', id);
        if (!before.movable) return blocked('locked', id);
        const after = { ...before, start: before.start + delta, end: before.end + delta };
        related.push({ before, after, action: 'move' });
        proposed.set(id, after);
      }
    }

    // Validate the final positions together, including incoming edges from outside the chain.
    for (const [id, bar] of proposed) {
      for (const edge of this.adjacent(id)) {
        const incoming = edge.to === id;
        const otherId = incoming ? edge.from : edge.to;
        const other = proposed.get(otherId) ?? lookup(otherId);
        if (!other) return blocked('missing', otherId);
        if (incoming ? other.end > bar.start : bar.end > other.start)
          return blocked('order', otherId);
      }
    }
    return result;
  }
}
