import { lowerBound, type TimelineBar, type TimelineEdit } from './timeline';

/** Stationary, visible endpoints by destination row. Reuse until the viewport or data changes. */
export class TimelineEdges {
  private readonly rows = new Map<string, number[]>();

  constructor(
    bars: readonly TimelineBar[],
    moving: ReadonlySet<string>,
    start: number,
    end: number,
  ) {
    for (const bar of bars) {
      if (moving.has(bar.id)) continue;
      const edges = this.rows.get(bar.row) ?? [];
      for (const t of [bar.start, bar.end]) if (t >= start && t <= end) edges.push(t);
      this.rows.set(bar.row, edges);
    }
    for (const edges of this.rows.values()) edges.sort((a, b) => a - b);
  }

  /** Compare the nearest neighbours of each moving edge in time units.
   * A group shares one correction. Ties favour the primary bar.
   */
  nearest(
    bars: readonly TimelineBar[],
    destination: (row: string) => string | undefined,
    action: TimelineEdit['action'],
    delta: number,
    radius: number,
    step: number,
  ) {
    let best: { time: number; delta: number } | undefined;
    let distance = radius;
    for (const bar of bars) {
      const row = destination(bar.row);
      const edges = row === undefined ? undefined : this.rows.get(row);
      if (!edges?.length) continue;
      const anchors = action === 'move' ? [bar.start, bar.end] : [bar[action]];
      const minimum = Math.min(step, bar.end - bar.start);
      for (const anchor of anchors) {
        const target = anchor + delta;
        const i = lowerBound(edges, (edge) => edge >= target);
        for (const time of [edges[i - 1], edges[i]]) {
          if (time === undefined) continue;
          if (action === 'start' && time > bar.end - minimum) continue;
          if (action === 'end' && time < bar.start + minimum) continue;
          const gap = Math.abs(time - target);
          if (gap < distance || (!best && gap === distance)) {
            best = { time, delta: time - anchor };
            distance = gap;
          }
        }
      }
    }
    return best;
  }
}
