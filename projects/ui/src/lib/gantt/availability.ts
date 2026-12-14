import { lowerBound, type TimelineBar } from './timeline';
import type { TimelineProposal } from './connections';

/** A closed period for a resource. Omit row to apply it to every track. */
export interface TimelineClosure {
  id: string;
  label: string;
  row?: string;
  start: number;
  end: number;
}

/** Return true to reject a same-row overlap. Use a symmetric rule for pairs moving together. */
export type TimelineCollision<T extends TimelineBar = TimelineBar> =
  'allow' | 'block' | ((moving: T, other: T) => boolean);

/** Identify both participants even when the offending edit is an offscreen follower. */
export type TimelineAvailabilityConflict = {
  /** Intersection in time units, independent of the painted width. */
  start: number;
  end: number;
  movingId: string;
} & (
  | { reason: 'collision'; id: string }
  | { reason: 'unavailable'; id: string; closure: TimelineClosure }
);

type Span = Pick<TimelineClosure, 'row' | 'start' | 'end'>;

/** Index each row by start and furthest end so a long interval survives shorter overlays. */
class Intervals<T extends Span> {
  private readonly rows = new Map<string | undefined, { span: T; through: number }[]>();

  constructor(spans: readonly T[]) {
    for (const span of spans) {
      const row = this.rows.get(span.row) ?? [];
      row.push({ span, through: span.end });
      this.rows.set(span.row, row);
    }
    for (const row of this.rows.values()) {
      row.sort((a, b) => a.span.start - b.span.start);
      for (let i = 1; i < row.length; i++)
        row[i].through = Math.max(row[i].through, row[i - 1].through);
    }
  }

  /** Half-open spans may touch. A point query finds periods containing that instant. */
  *overlaps(row: string | undefined, start: number, end: number) {
    const entries = this.rows.get(row);
    if (!entries) return;
    for (let i = lowerBound(entries, (e) => e.through > start); i < entries.length; i++) {
      const span = entries[i].span;
      if (start === end ? span.start > start : span.start >= end) break;
      if (span.end > start && span.end > span.start) yield span;
    }
  }
}

/** Reuse between pointer updates. Validate final positions independently from visual lane packing. */
export class TimelineAvailability<T extends TimelineBar = TimelineBar> {
  private readonly closed: Intervals<TimelineClosure>;
  private readonly occupied?: Intervals<T>;

  constructor(
    bars: readonly T[],
    closures: readonly TimelineClosure[] = [],
    private readonly collision: TimelineCollision<T> = 'allow',
  ) {
    const ids = new Set<string>();
    for (const c of closures) {
      if (ids.has(c.id) || !Number.isFinite(c.start) || !Number.isFinite(c.end) || c.end <= c.start)
        throw new Error('Duplicate or invalid timeline closure: ' + c.id);
      ids.add(c.id);
    }
    this.closed = new Intervals(closures);
    if (collision !== 'allow') this.occupied = new Intervals(bars);
  }

  /** Query global bands once and row-specific bands only for visible tracks. */
  closures(row: string | undefined, start: number, end: number) {
    return this.closed.overlaps(row, start, end);
  }

  /** Check the whole proposal atomically. Old locations of moving bars are vacant. */
  conflict(proposal: TimelineProposal<T>): TimelineAvailabilityConflict | undefined {
    return this.conflicts(proposal).next().value;
  }

  /** Iterate every blocked interval for review. The drag path can stop after the first. */
  *conflicts(proposal: TimelineProposal<T>): Generator<TimelineAvailabilityConflict, undefined> {
    const changes = [proposal.after, ...proposal.related.map((edit) => edit.after)];
    const moved = new Set(changes.map((bar) => bar.id));
    const destinations = this.occupied && changes.length > 1 ? new Intervals(changes) : undefined;
    const seen = new Set<string>();
    for (const bar of changes) {
      const { row, start, end, id: movingId } = bar;
      const overlap = (other: Span) => ({
        movingId,
        start: Math.max(other.start, start),
        end: Math.min(other.end, end),
      });
      for (const key of [row, undefined])
        for (const closure of this.closures(key, start, end))
          yield { reason: 'unavailable', id: closure.id, ...overlap(closure), closure };
      // Cues don't reserve duration, but must still respect closures.
      if (!this.occupied || start === end) continue;
      const blocked = (other: T) =>
        this.collision === 'block' ||
        (typeof this.collision === 'function' && this.collision(bar, other));
      for (const other of this.occupied.overlaps(row, start, end)) {
        if (!moved.has(other.id) && blocked(other))
          yield { reason: 'collision', id: other.id, ...overlap(other) };
      }
      if (destinations) {
        for (const other of destinations.overlaps(row, start, end)) {
          if (seen.has(other.id) && blocked(other))
            yield { reason: 'collision', id: other.id, ...overlap(other) };
        }
        seen.add(movingId);
      }
    }
    return undefined;
  }
}
