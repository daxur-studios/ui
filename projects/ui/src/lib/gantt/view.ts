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
