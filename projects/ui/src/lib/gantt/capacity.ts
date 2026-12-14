import type { TimelineBar } from './timeline';

/** A half-open interval in the host's time unit. */
export type TimelineInterval = Pick<TimelineBar, 'start' | 'end'>;

/** Totals for one resource. Booked, closed and free partition the window, with closures taking precedence. */
export interface TimelineCapacity {
  booked: number;
  closed: number;
  free: number;
  /** Duration with competing bookings or a booking inside a closure. Already included in the totals. */
  overlap: number;
  gaps: TimelineInterval[];
  longest: TimelineInterval | null;
}

/**
 * Measure a single-capacity lane from complete, unfiltered intervals in O(n log n).
 * Supply only capacity-consuming bookings and applicable closures. Points take no time.
 * Free time means uncovered by these inputs. The caller must verify coverage and eligibility.
 */
export function timelineCapacity(
  window: TimelineInterval,
  bookings: readonly TimelineInterval[],
  closures: readonly TimelineInterval[] = [],
): TimelineCapacity {
  const { start, end } = window;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
    throw new RangeError('Capacity requires a finite, positive window');
  const edges = new Map<number, { bookings: number; closures: number }>();
  function edge(time: number, kind: 'bookings' | 'closures', delta: number) {
    const counts = edges.get(time) ?? { bookings: 0, closures: 0 };
    counts[kind] += delta;
    edges.set(time, counts);
  }
  function collect(items: readonly TimelineInterval[], kind: 'bookings' | 'closures') {
    for (const item of items) {
      if (!Number.isFinite(item.start) || !Number.isFinite(item.end) || item.end < item.start)
        throw new RangeError('Invalid capacity interval');
      const left = Math.max(item.start, start);
      const right = Math.min(item.end, end);
      if (left >= right) continue;
      edge(left, kind, 1);
      edge(right, kind, -1);
    }
  }
  collect(bookings, 'bookings');
  collect(closures, 'closures');
  edge(end, 'bookings', 0);
  const result: TimelineCapacity = {
    booked: 0,
    closed: 0,
    free: 0,
    overlap: 0,
    gaps: [],
    longest: null,
  };
  let cursor = start,
    active = 0,
    closed = 0;
  for (const [time, delta] of [...edges].sort(([a], [b]) => a - b)) {
    const duration = time - cursor;
    if (active > 1 || (active && closed)) result.overlap += duration;
    if (closed) result.closed += duration;
    else if (active) result.booked += duration;
    else if (duration > 0) {
      result.free += duration;
      const gap = { start: cursor, end: time };
      result.gaps.push(gap);
      if (!result.longest || duration > result.longest.end - result.longest.start)
        result.longest = gap;
    }
    active += delta.bookings;
    closed += delta.closures;
    cursor = time;
  }
  return result;
}
