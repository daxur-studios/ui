import type { TimelineHit, TimelineQuery } from '@daxur-studios/ui';
import { clips, flights, tracks, fleet, type Segment, type Track } from './data';
import { assigned } from './dispatch';
import { DAY } from './time';

/** Use the same fields in the local filter and the worldwide schedule search. */
export function matchesSegment(bar: Segment, row: Track, query: string) {
  return [
    row.label,
    row.detail,
    row.group,
    bar.code,
    bar.label,
    bar.kind,
    ...(bar.kind === 'leg' ? Object.values(assigned(bar)) : []),
    bar.kind === 'leg' ? (bar.positioning ? 'Positioning POS' : 'Customer') : '',
  ].some((value) => value.toLowerCase().replace(/\s/g, '').includes(query));
}

/** Seek the recurring schedule directly. Local changes replace their original occurrences. */
export function seekSegment(
  q: TimelineQuery,
  video: boolean,
  edits: ReadonlyMap<string, Segment>,
  legsOnly = false,
): TimelineHit | null {
  const term = q.text.toLowerCase().replace(/\s/g, '');
  const rows = video ? tracks : fleet;
  const matches = (bar: Segment) =>
    (!legsOnly || bar.kind === 'leg') &&
    matchesSegment(
      bar,
      rows.find((r) => r.id === bar.row)!,
      term,
    );
  const [anchor, id]: [number, string | undefined] = q.cursor
    ? JSON.parse(q.cursor)
    : [q.anchor, undefined];
  const compare = (a: Segment, b: Segment) =>
    (a.start - b.start || a.id.localeCompare(b.id)) * q.direction;
  const after = (bar: Segment) =>
    id === undefined
      ? video ||
        (q.direction === 1 && bar.start >= anchor) ||
        (q.direction === -1 && bar.start < anchor + DAY)
      : (bar.start - anchor || bar.id.localeCompare(id)) * q.direction > 0;
  let next: Segment | undefined;
  if (video) {
    const list = clips
      .map((b) => edits.get(b.id) ?? b)
      .filter(matches)
      .sort(compare);
    next = list.find(after) ?? list[0];
  } else {
    next = [...edits.values()].filter((b) => matches(b) && after(b)).sort(compare)[0];
    const pattern = flights.filter(matches);
    // Each moved bar can remove at most one matching day from the repeating schedule.
    for (let offset = 0; pattern.length && offset <= edits.size + 1; offset++) {
      const day = Math.floor(anchor / DAY) + offset * q.direction;
      const candidate = pattern
        .map((b) => ({
          ...b,
          id: day ? day + '/' + b.id : b.id,
          start: day * DAY + b.start,
          end: day * DAY + b.end,
        }))
        .filter((b) => !edits.has(b.id) && after(b))
        .sort(compare)[0];
      if (!candidate) continue;
      if (!next || compare(candidate, next) < 0) next = candidate;
      break;
    }
  }
  if (!next) return null;
  const member = legsOnly
    ? (Object.values(assigned(next)).find((name) =>
        name.toLowerCase().replace(/\s/g, '').includes(term),
      ) ?? assigned(next).Captain)
    : undefined;
  return {
    id: next.id,
    row: member ?? next.row,
    start: next.start,
    end: next.end,
    label: [next.code, next.label, member].filter(Boolean).join(' · '),
    cursor: JSON.stringify([next.start, next.id]),
  };
}
