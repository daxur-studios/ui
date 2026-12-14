import { TimelineDirectory } from './packing';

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
  /** Host-supplied visual emphasis. Describe the reason on the associated bar too. */
  attention?: boolean;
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

/** Pack half-open intervals once per data change. Touching ends can reuse a lane. */
export function layoutTimeline<T extends TimelineBar>(
  rows: readonly TimelineRow[],
  bars: readonly T[],
) {
  return new TimelineDirectory<T>(rows).layout(bars);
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
        const { bar } = lane[i];
        // A point can sit on a boundary. A duration touching it has no visible extent.
        if (bar.start === bar.end ? bar.start >= start : bar.end > start && bar.start < end)
          visible.push(lane[i]);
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
