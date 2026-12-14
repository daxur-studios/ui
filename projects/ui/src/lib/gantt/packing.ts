import type { TimelineRow, TimelineBar, TimelineTrack, TimelineItem } from './timeline';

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

/** Index the stable directory once. Paged changes only allocate lane queues for occupied rows.
 * The viewport treats tracks as immutable. Never retain an activity after its page leaves.
 */
export class TimelineDirectory<T extends TimelineBar> {
  readonly index = new Map<string, number>();
  private readonly empty: TimelineTrack<T>[] = [];

  constructor(private readonly rows: readonly TimelineRow[]) {
    rows.forEach((row, i) => this.index.set(row.id, i));
    if (this.index.size !== rows.length) throw new Error('Duplicate timeline row');
  }

  layout(bars: readonly T[]) {
    const groups = new Array<T[] | undefined>(this.rows.length);
    for (const bar of bars) {
      const i = this.index.get(bar.row);
      if (
        i === undefined ||
        !Number.isFinite(bar.start) ||
        !Number.isFinite(bar.end) ||
        bar.end < bar.start
      )
        throw new Error('Invalid timeline bar or row: ' + bar.id);
      (groups[i] ??= []).push(bar);
    }
    const items = new Map<string, TimelineItem<T>>();
    let height = 0;
    const tracks = this.rows.map((row, i) => {
      const first = height;
      const group = groups[i];
      if (!group) {
        height++;
        // A stack above this row may have changed its offset since the last page.
        if (this.empty[i]?.first !== first) this.empty[i] = { row, first, lanes: [[]] };
        return this.empty[i];
      }
      const queue = new LaneQueue();
      const lanes: TimelineItem<T>[][] = [[]];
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
}
