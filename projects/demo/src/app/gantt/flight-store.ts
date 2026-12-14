import type { TimelineClosure } from '@daxur-studios/ui';
import type { Segment } from './data';
import type { Assessment } from './proposal';

/** Immutable changes over the generated schedule. A single version covers all resources. */
export interface FlightSnapshot {
  version: number;
  edits: ReadonlyMap<string, Segment>;
  holds: readonly TimelineClosure[];
  canUndo: boolean;
}

export type Simulation = 'normal' | 'checking' | 'saving' | 'reject' | 'lost';
export type ReviewState = 'editing' | 'checking' | 'saving' | 'unknown' | 'rejected' | 'stale';
type Outcome = 'confirmed' | 'rejected' | 'stale';

/** In-memory authority for one demo. Only publish its immutable snapshot on confirmation or refresh. */
export class FlightStore {
  private readonly receipts = new Map<number, Outcome>();
  private readonly history: Map<string, Segment | undefined>[] = [];
  private current: FlightSnapshot = { version: 0, edits: new Map(), holds: [], canUndo: false };

  get snapshot() {
    return this.current;
  }

  private write(bars: readonly Segment[], holds = this.current.holds) {
    const edits = new Map(this.current.edits);
    for (const bar of bars) edits.set(bar.id, bar);
    this.current = {
      version: this.current.version + 1,
      edits,
      holds,
      canUndo: !!this.history.length,
    };
    return this.current;
  }

  /** Quick edits and confirmed proposals both create exactly one undo entry. */
  save(bars: readonly Segment[]) {
    this.history.push(new Map(bars.map(({ id }) => [id, this.current.edits.get(id)])));
    return this.write(bars);
  }

  /** Simulate another planner. Older undo snapshots can no longer be safely restored. */
  refresh(change: Segment | TimelineClosure) {
    this.history.length = 0;
    return 'kind' in change
      ? this.write([change])
      : this.write([], [...this.current.holds, change]);
  }

  /** Check and replace without yielding. A retry returns the receipt even after later edits. */
  commit(id: number, base: number, allowed: boolean, validate: () => Assessment): Outcome {
    const prior = this.receipts.get(id);
    if (prior) return prior;
    let outcome: Outcome = 'rejected';
    if (base !== this.current.version) outcome = 'stale';
    else if (allowed) {
      const result = validate();
      if (!result.count && result.changed) {
        this.save([...result.edits.map((edit) => edit.after), ...result.additions]);
        outcome = 'confirmed';
      }
    }
    this.receipts.set(id, outcome);
    return outcome;
  }

  receipt(id: number) {
    return this.receipts.get(id);
  }

  /** Restore only the immediate predecessor of the exact revision the user can see. */
  undo(version: number) {
    if (version !== this.current.version) return;
    const previous = this.history.pop();
    if (!previous) return;
    const edits = new Map(this.current.edits);
    for (const [id, bar] of previous) {
      if (bar) edits.set(id, bar);
      else edits.delete(id);
    }
    this.current = { ...this.current, edits, version: version + 1, canUndo: !!this.history.length };
    return this.current;
  }
}

/** Find a genuinely vacant part of the proposed slot for a competing aircraft hold. */
export function competingHold(plan: Assessment, version: number): TimelineClosure | undefined {
  const { before } = plan.proposal;
  const after = plan.additions[0] ?? plan.proposal.after;
  if (after.kind === 'standby') return;
  const originals = new Map(plan.edits.map((edit) => [edit.before.id, edit.before]));
  const busy = [
    ...plan.schedule
      .filter((bar) => !plan.additions.includes(bar))
      .map((bar) => originals.get(bar.id) ?? bar)
      .filter((bar) => bar.kind !== 'standby'),
    ...plan.closures,
  ]
    .filter((span) => !span.row || span.row === after.row)
    .sort((a, b) => a.start - b.start);
  let start = after.start;
  for (const span of busy) {
    if (span.start > start) break;
    start = Math.max(start, span.end);
  }
  const next = busy.find((span) => span.start > start);
  const end = Math.min(after.end, next?.start ?? Infinity);
  if (start >= end) return;
  return {
    id: 'hold-' + version + '-' + before.id,
    row: after.row,
    start,
    end,
    label: 'Planner hold',
  };
}
