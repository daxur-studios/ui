import type { TimelineBar, TimelineRow } from './timeline';

/** Project a display list without changing identity or the host's editing data. */
export function projectTimeline<R extends TimelineRow, T extends TimelineBar>(
  rows: readonly R[],
  bars: readonly T[],
  options: {
    includeRow?: (row: R) => boolean;
    includeBar?: (bar: T, row: R) => boolean;
    compareRows?: (a: R, b: R) => number;
    hideEmpty?: boolean;
  } = {},
) {
  const candidates = options.includeRow ? rows.filter(options.includeRow) : [...rows];
  const index = new Map(candidates.map((row) => [row.id, row]));
  const occupied = new Set<string>();
  const matches = bars.filter((bar) => {
    const row = index.get(bar.row);
    if (!row || (options.includeBar && !options.includeBar(bar, row))) return false;
    occupied.add(bar.row);
    return true;
  });
  const display = options.hideEmpty ? candidates.filter((row) => occupied.has(row.id)) : candidates;
  if (options.compareRows) display.sort(options.compareRows);
  return { rows: display, bars: matches };
}

/** Collect matching resources before folding groups, keeping controls separate from drop targets. */
export function groupTimeline<R extends TimelineRow, T extends TimelineBar>(
  rows: readonly R[],
  bars: readonly T[],
  key: (row: R) => string,
  collapsed: ReadonlySet<string> = new Set(),
) {
  const buckets = new Map<string, R[]>();
  for (const row of rows) {
    const id = key(row);
    const bucket = buckets.get(id);
    if (bucket) bucket.push(row);
    else buckets.set(id, [row]);
  }
  const groups = Array.from(buckets, ([id, members]) => ({
    id,
    rows: members,
    collapsed: collapsed.has(id),
  }));
  const expanded = groups.flatMap((group) => (group.collapsed ? [] : group.rows));
  const visible = new Set(expanded.map((row) => row.id));
  return { groups, rows: expanded, bars: bars.filter((bar) => visible.has(bar.row)) };
}

/** Move one resource into the target's slot, shifting intervening eligible resources by one. */
export interface TimelineRowMove {
  from: string;
  to: string;
}

/** Reorder only eligible slots in source order. Supply the filtered members of one group
 * to leave other groups and hidden resources exactly where they were. Stale requests do nothing.
 */
export function reorderTimelineRows<R extends TimelineRow>(
  rows: readonly R[],
  move: TimelineRowMove,
  eligible: readonly TimelineRow[] = rows,
): readonly R[] {
  if (move.from === move.to) return rows;
  const ids = new Set(eligible.map((row) => row.id));
  const slots = rows.filter((row) => ids.has(row.id));
  const from = slots.findIndex((row) => row.id === move.from);
  const to = slots.findIndex((row) => row.id === move.to);
  if (from < 0 || to < 0) return rows;
  slots.splice(to, 0, ...slots.splice(from, 1));
  let i = 0;
  return rows.map((row) => (ids.has(row.id) ? slots[i++] : row));
}
