import type { TimelineHit, TimelinePageSource, TimelineQuery } from '@daxur-studios/ui';
import {
  BLOCK,
  WEEK,
  ROTATION_WEEKS,
  activities,
  reserve,
  type Activity,
  type Person,
  type crewWindow,
} from './roster';
import { DAY } from './time';

/** A short run of days lets a single row block span the normal viewport and its margin. */
const TILE_DAYS = 3;
/** Keep neighbouring time and resource blocks warm on a round trip. */
export const SPARE_TILES = 16;
type Tile = ReturnType<typeof crewWindow> & { overview: boolean };

/** Align requests to fixed boundaries so small pans share the same cache entries. */
export function tiles(bounds: ReturnType<typeof crewWindow>, overview: boolean, count: number) {
  const result: Tile[] = [];
  for (let first = bounds.first; first < Math.min(count, bounds.last); first += BLOCK)
    for (
      let from = Math.floor(bounds.from / TILE_DAYS) * TILE_DAYS;
      from <= bounds.to;
      from += TILE_DAYS
    )
      result.push({
        first,
        last: Math.min(count, first + BLOCK),
        from,
        to: from + TILE_DAYS - 1,
        overview,
      });
  return result;
}

function normalize(value: string) {
  return value.toLowerCase().replace(/\s/g, '');
}

/** Search repeating patterns once, then seek across dates without generating the whole roster. */
export function seekCrew(rows: Person[], q: TimelineQuery): TimelineHit | null {
  const staff = /\bC\d{4}\b/i.exec(q.text)?.[0];
  const term = normalize(staff ? q.text.replace(staff, '') : q.text);
  const candidates = rows.flatMap((person) => {
    if (staff && person.id !== staff.toUpperCase()) return [];
    const personMatch = person.keys.some((key) => key.includes(term));
    const standby = personMatch || 'standby'.includes(term);
    const parts =
      personMatch || 'duty'.includes(term)
        ? [person.parts[0]]
        : person.parts.filter(
            ([kind, label]) =>
              normalize(label).includes(term) ||
              (kind === 'position' ? 'positioningpos' : kind).includes(term),
          );
    return standby || parts.length ? [{ person, standby, parts }] : [];
  });
  if (!candidates.length) return null;
  const backwards = q.direction < 0;
  if (backwards) candidates.reverse();
  const [origin, rank] = q.cursor?.split(':').map(Number) ?? [Math.floor(q.anchor / DAY)];
  // A full rotation plus the starting weekday covers every recurring match, even a lone reserve.
  for (let step = 0; step <= WEEK * ROTATION_WEEKS; step++) {
    const day = origin + step * q.direction;
    for (const { person, standby, parts } of candidates) {
      const onCall = reserve(person, day);
      const first = Math.floor(day / WEEK) * WEEK;
      if (onCall && (!standby || (step && day !== (backwards ? first + WEEK - 1 : first))))
        continue;
      const matches = onCall ? [] : parts;
      const count = onCall ? 1 : matches.length;
      for (let n = 0; n < count; n++) {
        const i = backwards ? count - n - 1 : n;
        const order = person.index + i / (person.parts.length + 1);
        if (!step && rank !== undefined && (order - rank) * q.direction <= 0) continue;
        const part = matches[i];
        const label = onCall ? 'Standby' : part[1];
        return {
          row: person.id,
          id: person.id + '/' + (onCall ? first + '/standby' : day + '/' + label),
          start: day * DAY + (onCall ? 0 : part[2]),
          end: onCall ? (first + WEEK) * DAY : day * DAY + part[3],
          label: person.id + ' · ' + person.label + ' · ' + label,
          cursor: day + ':' + order,
        };
      }
    }
  }
  return null;
}

/** The optional API is same-origin. The default demo needs no service or credentials. */
async function post<T>(path: string, body: unknown, signal: AbortSignal): Promise<T> {
  const response = await fetch('/api/gantt/crew/' + path, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error('Roster request failed');
  return response.json();
}
export function rosterSource(rows: Person[], http: boolean) {
  const source: TimelinePageSource<Tile, Activity> = {
    key: (tile) => [tile.first, tile.from, tile.overview].join('/'),
    async load(tile, signal) {
      if (!http) return activities(rows, tile, tile.overview);
      const data = await post<Activity[]>('page', tile, signal);
      if (
        !Array.isArray(data) ||
        data.some(
          (b) =>
            !b?.person ||
            !b.duty ||
            !b.id ||
            b.row !== b.person.id ||
            !Number.isFinite(b.start) ||
            !Number.isFinite(b.end),
        )
      )
        throw new Error('Invalid roster page');
      return data;
    },
  };
  return {
    source,
    lookup: async (q: TimelineQuery, signal: AbortSignal) => {
      if (!http) return seekCrew(rows, q);
      const hit = await post<TimelineHit | null>('find', q, signal);
      if (
        hit !== null &&
        (!hit?.id ||
          !hit.cursor ||
          !rows.some((r) => r.id === hit.row) ||
          !Number.isFinite(hit.start) ||
          !Number.isFinite(hit.end))
      )
        throw new Error('Invalid crew match');
      return hit;
    },
  };
}
