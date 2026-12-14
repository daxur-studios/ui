import { lowerBound, type TimelineItem, type TimelineTrack, type TimelineBar } from './timeline';

/** Walk packed lanes in the displayed time band, including rows outside the rendered window.
 * Prefer the booking nearest the visible midpoint of the source. Ties follow paint order.
 */
export function adjacentBooking<T extends TimelineBar>(
  tracks: readonly TimelineTrack<T>[],
  source: TimelineItem<T>,
  step: -1 | 1,
  start: number,
  end: number,
): T | undefined {
  const anchor = (Math.max(start, source.bar.start) + Math.min(end, source.bar.end)) / 2;
  let row = lowerBound(tracks, (t) => t.first + t.lanes.length > source.lane);
  let index = source.lane + step - tracks[row].first;
  while (tracks[row]) {
    const lanes = tracks[row].lanes;
    for (; lanes[index]; index += step) {
      const lane = lanes[index];
      let nearest: T | undefined;
      let gap = Infinity;
      for (let i = lowerBound(lane, (item) => item.through >= start); i < lane.length; i++) {
        const { bar } = lane[i];
        if (bar.start > end) break;
        if (bar.start === bar.end ? bar.start < start : bar.end <= start || bar.start >= end)
          continue;
        const distance = Math.max(0, bar.start - anchor, anchor - bar.end);
        if (distance < gap) {
          nearest = bar;
          gap = distance;
        }
        if (!gap || bar.start > anchor) break;
      }
      if (nearest) return nearest;
    }
    row += step;
    index = step > 0 ? 0 : (tracks[row]?.lanes.length ?? 0) - 1;
  }
  return undefined;
}
