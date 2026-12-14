import { describe, expect, it } from 'vitest';
import { makeRoster, activities, crewWindow } from './roster';
import { seekCrew, tiles } from './roster-source';
import { seekSegment } from './find-segment';
import { flights } from './data';
import { DAY } from './time';
import type { TimelineQuery } from '@daxur-studios/ui';

describe('Search outside the loaded area', () => {
  const people = makeRoster();
  const q: TimelineQuery = { text: 'C5000 DX 614', anchor: 19 * DAY, direction: 1 };
  it('skips reserve both ways and resolves to actual bar IDs', () => {
    const next = seekCrew(people, q)!;
    expect(next.id).toBe('C5000/21/DX 614');
    const back = seekCrew(people, { ...q, direction: -1, cursor: next.cursor })!;
    expect(back.id).toBe('C5000/13/DX 614');
    expect(seekCrew(people, { ...q, cursor: back.cursor })).toEqual(next);
    expect(seekCrew(people, { ...q, text: 'C5000 DX 105' })).toBeNull();
  });
  it('visits a continuous standby only once across adjacent pages', () => {
    const query = { ...q, text: 'C5000 standby' };
    const hit = seekCrew(people, query)!;
    const next = seekCrew(people, { ...query, cursor: hit.cursor })!;
    expect(hit.id).toBe('C5000/14/standby');
    expect(next.id).toBe('C5000/56/standby');
  });
  it('matches a direct scan across negative page boundaries and the end of the roster', () => {
    const bounds = crewWindow({ firstRow: 4997, lastRow: 4999, start: -7 * DAY, end: DAY });
    const pages = tiles(bounds, false, people.length);
    const ids = new Set(pages.flatMap((p) => activities(people, p, false).map((a) => a.id)));
    for (const b of activities(people, bounds, false)) expect(ids.has(b.id)).toBe(true);
    expect(pages.every((p) => p.last <= people.length)).toBe(true);
  });
  it('respects cross-midnight moves and searches by the edited aircraft', () => {
    const segment = flights.find((b) => b.id === 'DX 105')!;
    const moved = { ...segment, start: 2 * DAY + 10, end: 2 * DAY + 60, row: 'G-AX10' };
    const edits = new Map([[moved.id, moved]]);
    const query = { ...q, anchor: 0, text: 'DX105' };
    const next = seekSegment(query, false, edits)!;
    expect(next.id).toBe('1/DX 105');
    expect(seekSegment({ ...query, cursor: next.cursor }, false, edits)?.id).toBe(moved.id);
    expect(seekSegment({ ...query, anchor: 2 * DAY, text: moved.row }, false, edits)?.id).toBe(
      moved.id,
    );
  });
});
