/** One resource or media track. Overlays share a lane in chronological paint order. */
export interface TimelineRow {
  id: string;
  label: string;
  overlap?: 'stack' | 'overlay';
}

/** Time uses the caller's unit throughout. A zero-length interval is a point. */
export interface TimelineBar {
  id: string;
  row: string;
  label: string;
  start: number;
  end: number;
  movable?: boolean;
  resizable?: boolean;
  kind?: string;
}

/** A directed relationship from the end of one bar to the start of another. */
export interface TimelineLink {
  from: string;
  to: string;
}

/** A background range, or a vertical rule when end is absent. */
export interface TimelineGuide {
  start: number;
  end?: number;
  label: string;
}

/** An immutable edit proposal. A host may validate, persist or reject it. */
export interface TimelineEdit<T extends TimelineBar = TimelineBar> {
  before: T;
  after: T;
  action: 'move' | 'start' | 'end';
}

/** Window consumers can request missing time pages and resource slices. */
export interface TimelineWindow {
  start: number;
  end: number;
  firstRow: number;
  lastRow: number;
}

/** Position in a logical lane grid, independent of zoom and scroll. */
export interface TimelineItem<T extends TimelineBar> {
  bar: T;
  lane: number;
  through: number;
}

/** A row spans as many lanes as its maximum simultaneous occupancy. */
export interface TimelineTrack<T extends TimelineBar> {
  row: TimelineRow;
  first: number;
  lanes: TimelineItem<T>[][];
}

/** First entry matching a monotone predicate, or length past the last match. */
export function lowerBound<T>(entries: readonly T[], match: (entry: T) => boolean) {
  let lo = 0;
  let hi = entries.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (match(entries[mid])) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** Earliest available lane at the root. Only that lane can need replacing. */
class LaneQueue {
  private readonly heap: { end: number; lane: number }[] = [];

  take(start: number, end: number) {
    const heap = this.heap;
    if (!heap.length || heap[0].end > start) {
      const item = { end, lane: heap.length };
      let i = heap.length;
      while (i > 0) {
        const parent = (i - 1) >>> 1;
        if (heap[parent].end <= end) break;
        heap[i] = heap[parent];
        i = parent;
      }
      heap[i] = item;
      return item.lane;
    }
    const item = heap[0];
    item.end = end;
    let i = 0;
    while (true) {
      let child = i * 2 + 1;
      if (child >= heap.length) break;
      if (heap[child + 1]?.end < heap[child].end) child++;
      if (heap[child].end >= end) break;
      heap[i] = heap[child];
      i = child;
    }
    heap[i] = item;
    return item.lane;
  }
}

/** Pack half-open intervals once per data change. Touching ends can reuse a lane. */
export function layoutTimeline<T extends TimelineBar>(
  rows: readonly TimelineRow[],
  bars: readonly T[],
) {
  const groups = new Map(rows.map((row) => [row.id, [] as T[]]));
  if (groups.size !== rows.length) throw new Error('Duplicate timeline row');
  for (const bar of bars) {
    const group = groups.get(bar.row);
    if (!group || !Number.isFinite(bar.start) || !Number.isFinite(bar.end) || bar.end < bar.start)
      throw new Error('Invalid timeline bar or row: ' + bar.id);
    group.push(bar);
  }
  const items = new Map<string, TimelineItem<T>>();
  let height = 0;
  const tracks = rows.map((row) => {
    const queue = new LaneQueue();
    const lanes: TimelineItem<T>[][] = [[]];
    const first = height;
    const group = groups.get(row.id)!;
    group.sort((a, b) => a.start - b.start || b.end - a.end || a.id.localeCompare(b.id));
    for (const bar of group) {
      if (items.has(bar.id)) throw new Error('Duplicate timeline bar: ' + bar.id);
      const index = row.overlap === 'overlay' ? 0 : queue.take(bar.start, bar.end);
      const lane = (lanes[index] ??= []);
      const through = Math.max(bar.end, lane.at(-1)?.through ?? -Infinity);
      const item = { bar, lane: first + index, through };
      items.set(bar.id, item);
      lane.push(item);
    }
    height += lanes.length;
    return { row, first, lanes };
  });
  return { height, tracks, items };
}

/** Query sorted lanes without losing long clips under later overlapping clips. */
export function queryTimeline<T extends TimelineBar>(
  tracks: TimelineTrack<T>[],
  low: number,
  high: number,
  start: number,
  end: number,
) {
  const firstRow = lowerBound(tracks, (t) => t.first + t.lanes.length > low);
  const lastRow = lowerBound(tracks, (t) => t.first >= high) - 1;
  const visible: TimelineItem<T>[] = [];
  for (let r = firstRow; r <= lastRow; r++) {
    const track = tracks[r];
    const lanes = track.lanes;
    for (
      let l = Math.max(0, Math.floor(low) - track.first);
      l < lanes.length && track.first + l < high;
      l++
    ) {
      const lane = lanes[l];
      for (
        let i = lowerBound(lane, (item) => item.through >= start);
        i < lane.length && lane[i].bar.start <= end;
        i++
      ) {
        if (lane[i].bar.end >= start) visible.push(lane[i]);
      }
    }
  }
  return { firstRow, lastRow, visible };
}

/** Snap the delta to preserve an off-grid start. Exact edge alignment skips rounding but retains the trim minimum. */
export function proposeEdit<T extends TimelineBar>(
  bar: T,
  action: TimelineEdit['action'],
  delta: number,
  step: number,
  row = bar.row,
  exact = false,
): TimelineEdit<T> | null {
  if (!Number.isFinite(delta) || !Number.isFinite(step) || step <= 0) return null;
  const shift = exact ? delta : Math.round(delta / step) * step;
  if (action === 'move') {
    if (!bar.movable) return null;
    return {
      before: bar,
      action,
      after: { ...bar, row, start: bar.start + shift, end: bar.end + shift },
    };
  }
  if (!bar.resizable || bar.start === bar.end) return null;
  const after = { ...bar };
  if (action === 'start')
    after.start = Math.min(bar.start + shift, bar.end - Math.min(step, bar.end - bar.start));
  else after.end = Math.max(bar.end + shift, bar.start + Math.min(step, bar.end - bar.start));
  return { before: bar, action, after };
}
