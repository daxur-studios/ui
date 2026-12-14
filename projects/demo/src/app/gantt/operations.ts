import { fleet, type Segment } from './data';

/** Presentation choices belong to this application. */
export const LENSES = ['Schedule', 'Tracking', 'Tasks', 'Crew'] as const;
export type Lens = (typeof LENSES)[number];
/** Alternative tracking treatments for the same schedule and estimates. */
export const STYLES = ['Mini bar', 'Bracket', 'Delta'] as const;
export type Style = (typeof STYLES)[number];

/** Fictional feed offsets from the originally published times, in minutes. */
const REPORTS = new Map<string, [number, number]>([
  ['DX 104', [3, -8]],
  ['DX 105', [12, 60]],
  ['DX 220', [0, 0]],
  ['DX 304', [5, 18]],
  ['DX 406', [-4, -12]],
  ['DX 502', [0, 5]],
  ['DX 503', [4, 0]],
  ['DX 612', [6, 24]],
  ['DX 614', [0, -5]],
  ['DX 721', [20, 40]],
  ['DX 800', [0, 0]],
  ['DX 910', [8, 9]],
  ['DX 413', [0, -9]],
  ['DX 513', [5, 15]],
]);
/** A second sample packet revises just one ETA. */
const RECOVERY = 40;

/** Attach absolute times once when loading a page. Dragging the plan preserves the feed. */
export function report(bar: Segment, offset: number) {
  const drift = REPORTS.get(bar.code);
  return drift
    ? { start: offset + bar.start + drift[0], end: offset + bar.end + drift[1] }
    : undefined;
}

/** Examples of upstream checks. No personal records or medical decisions in the UI. */
const AIRCRAFT = new Map(fleet.map((row) => [row.id, row.group]));
/** A completed checklist contains every item. */
export const TASKS = ['Briefing', 'Load sheet', 'Dispatch release', 'Boarding'];
/** Sample outstanding items supplied by the operations desk. */
const PENDING = new Map([
  ['DX 105', ['Load sheet', 'Dispatch release']],
  ['DX 208', ['Boarding']],
  ['DX 304', ['Briefing']],
  ['DX 502', ['Dispatch release']],
  ['DX 614', ['Boarding']],
  ['DX 721', ['Boarding']],
  ['DX 801', ['Load sheet']],
  ['DX 910', ['Briefing']],
]);
/** A mock result with only the information needed at the dispatch desk. */
export function operations(bar: Segment, revised: boolean) {
  const estimate =
    revised && bar.id === 'DX 105' && bar.report
      ? { ...bar.report, end: bar.report.end - RECOVERY }
      : bar.report;
  const delta = estimate ? Math.round(estimate.end - bar.end) : null;
  const pending = PENDING.get(bar.code) ?? [];
  const pairing = bar.code === 'DX 105' || bar.code === 'DX 612';
  const type = AIRCRAFT.get(bar.row);
  const qualification =
    (bar.code === 'DX 220' && type === 'A321') || (bar.code === 'DX 406' && type === 'A320');
  return { estimate, delta, pending, pairing, qualification, type };
}
export type Operations = ReturnType<typeof operations>;

/** Keep compact text equivalent to the symbol and colour. */
export function status(lens: Lens, info: Operations) {
  const { delta, pending, pairing, qualification, type } = info;
  switch (lens) {
    case 'Tasks':
      return {
        tone: pending.length ? 'alert' : 'ok',
        icon: pending.length ? 'open' : 'check',
        text: pending.length ? pending.length + ' open' : 'All done',
      };
    case 'Crew':
      if (pairing) return { tone: 'alert', icon: 'pair', text: 'Pairing' };
      if (qualification) return { tone: 'alert', icon: 'badge', text: type + ' rating' };
      return { tone: 'ok', icon: 'check', text: 'Cleared' };
    default:
      if (delta === null) return { tone: 'quiet', icon: 'empty', text: 'No report' };
      if (delta === 0) return { tone: 'ok', icon: 'check', text: 'On time' };
      return {
        tone: delta > 0 ? 'late' : 'ok',
        icon: delta > 0 ? 'late' : 'early',
        text: (delta > 0 ? '+' : '−') + Math.abs(delta) + 'm',
      };
  }
}

/** A delay-only line runs between arrival times, even when the estimate is earlier. */
export function comparison(bar: Segment, info: Operations, style: Style) {
  const span = info.estimate;
  if (!span || style !== 'Delta') return span;
  return { start: Math.min(bar.end, span.end), end: Math.max(bar.end, span.end) };
}
