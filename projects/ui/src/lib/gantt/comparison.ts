import { layoutTimeline, lowerBound, queryTimeline, type TimelineBar } from './timeline';

/** A second time span for a scheduled item. Never participates in scheduling or editing. */
export interface TimelineComparison {
  start: number;
  end: number;
}

/** Keep an independent time index so even the tail of a delay can enter the viewport alone.
 * Pack simultaneous estimates into slices of their original lane's bottom margin.
 */
export function indexComparisons<T extends TimelineBar>(
  layout: ReturnType<typeof layoutTimeline<T>>,
  compare: (bar: T) => TimelineComparison | undefined,
) {
  // Only build rails for lanes that actually have a comparison in this page.
  const occupied = new Set<number>();
  const ranges = [];
  for (const { bar, lane } of layout.items.values()) {
    const span = compare(bar);
    if (!span) continue;
    occupied.add(lane);
    ranges.push({
      start: span.start,
      end: span.end,
      id: bar.id,
      label: bar.label,
      row: String(lane),
      owner: bar,
      parentLane: lane,
    });
  }
  const lanes = [...occupied].sort((a, b) => a - b);
  const rows = lanes.map((lane) => ({ id: String(lane), label: String(lane) }));
  const { tracks, height } = layoutTimeline(rows, ranges);
  const byLane = new Map(lanes.map((lane, i) => [lane, tracks[i]]));
  const boundary = (limit: number) =>
    tracks[lowerBound(lanes, (lane) => lane >= limit)]?.first ?? height;
  return (low: number, high: number, start: number, end: number) => {
    const first = boundary(Math.floor(low));
    const last = boundary(Math.ceil(high));
    if (high <= 0 || first >= last) return [];
    return queryTimeline(tracks, first, last, start, end).visible.map(({ bar, lane }) => {
      const track = byLane.get(bar.parentLane)!;
      return {
        bar: bar.owner,
        lane: bar.parentLane,
        slice: lane - track.first,
        count: track.lanes.length,
        start: bar.start,
        end: bar.end,
      };
    });
  };
}
