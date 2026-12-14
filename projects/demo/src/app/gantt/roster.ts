import type { TimelineBar, TimelineWindow } from '@daxur-studios/ui';

import { DAY } from './time';
/** Whole-week reserve windows have an exclusive end. */
export const WEEK = 7;
/** Demo roster size. Keep stable rows, page their activities independently. */
const COUNT = 5000;
/** Prefetch adjacent blocks so small pans leave the layout alone. */
export const BLOCK = 32;
/** An illustrative pattern for one day of a rotation. */
type Part = [
  kind: 'taxi' | 'ready' | 'flight' | 'position',
  label: string,
  start: number,
  end: number,
];
/** Flight identifiers match the published sample. This is independent of live edits. */
const ROTATIONS: Part[][] = [
  [
    ['taxi', 'Taxi to LHR', 300, 340],
    ['ready', 'Ready', 340, 375],
    ['flight', 'DX 104', 375, 465],
    ['flight', 'DX 105', 510, 600],
    ['flight', 'DX 208', 655, 785],
  ],
  [
    ['taxi', 'Taxi to EDI', 330, 375],
    ['ready', 'Ready', 375, 410],
    ['position', 'DX 220', 410, 490],
    ['flight', 'DX 304', 555, 635],
    ['flight', 'DX 305', 687, 767],
  ],
  [
    ['taxi', 'Taxi to CDG', 360, 415],
    ['ready', 'Ready', 415, 460],
    ['flight', 'DX 406', 460, 610],
    ['position', 'DX 407', 700, 850],
  ],
  [
    ['taxi', 'Taxi to BER', 395, 445],
    ['ready', 'Ready', 445, 495],
    ['position', 'DX 721', 495, 610],
    ['flight', 'DX 722', 679, 794],
  ],
  [
    ['taxi', 'Taxi to MAD', 295, 330],
    ['ready', 'Ready', 330, 366],
    ['flight', 'DX 612', 366, 483],
    ['flight', 'DX 614', 535, 610],
  ],
];
/** Reuse fictional names with a unique staff number for load testing. */
const NAMES = [
  'Maya Chen',
  'Theo Brooks',
  'Ida Novak',
  'Alex Silva',
  'Nina Park',
  'Leo Rossi',
  'Zoe Bell',
  'Jules Lane',
  'Noah Wood',
  'Rae Stone',
];
/** Reserve assignment rotates by week, including before the sample epoch. */
export const ROTATION_WEEKS = 6;
/** Put a reserve in the first few visible rows. */
const RESERVE_OFFSET = 3;
/** Illustrative role labels, not flight eligibility rules. */
const ROLES = ['Captain', 'First officer', 'Cabin lead', 'Cabin crew'];
/** Compact crew id length after the prefix. */
const DIGITS = 4;
function normal(value: string) {
  return value.toLowerCase().replace(/\s/g, '');
}
export function makeRoster() {
  return Array.from({ length: COUNT }, (_, index) => {
    const id = 'C' + String(index + 1).padStart(DIGITS, '0');
    const label = NAMES[index % NAMES.length],
      role = ROLES[index % ROLES.length];
    const parts = ROTATIONS[index % ROTATIONS.length];
    return { id, label, role, index, parts, keys: [id, label, role].map(normal) };
  });
}
export type Person = ReturnType<typeof makeRoster>[number];
export interface Activity extends TimelineBar {
  person: Person;
  kind: Part[0] | 'standby' | 'duty';
  duty: { start: number; end: number };
}
export function reserve(person: Person, day: number) {
  return (person.index + Math.floor(day / WEEK) + RESERVE_OFFSET) % ROTATION_WEEKS === 0;
}
/** Search the entire roster for the chosen date without generating its bookings. */
export function findCrew(rows: Person[], query: string, day: number) {
  const q = normal(query);
  if (!q) return [];
  return rows.flatMap((person) => {
    const standby = reserve(person, day);
    const match =
      person.keys.some((key) => key.includes(q)) || (standby ? 'standby' : 'duty').includes(q);
    const part =
      match || standby
        ? undefined
        : person.parts.find(
            ([kind, label]) =>
              normal(label).includes(q) ||
              (kind === 'position' ? 'positioning pos' : kind).includes(q),
          );
    return match || part
      ? [
          {
            person,
            start: day * DAY + (part?.[2] ?? person.parts[0][2]),
            end: day * DAY + (part?.[3] ?? person.parts.at(-1)![3]),
            label: part?.[1] ?? (standby ? 'Standby' : 'Duty'),
          },
        ]
      : [];
  });
}
/** Quantise both axes. A week view can span several time pages. */
export function crewWindow(view: TimelineWindow) {
  return {
    first: Math.max(0, Math.floor(view.firstRow / BLOCK) * BLOCK - BLOCK),
    last: (Math.floor(view.lastRow / BLOCK) + 2) * BLOCK,
    from: Math.floor(view.start / DAY) - 1,
    to: Math.floor(view.end / DAY) + 1,
  };
}
/** Generate each week-spanning standby once, even across page boundaries. */
export function activities(
  rows: Person[],
  bounds: ReturnType<typeof crewWindow>,
  overview: boolean,
) {
  const out: Activity[] = [];
  for (const person of rows.slice(bounds.first, bounds.last)) {
    const row = person.id;
    for (let day = bounds.from; day <= bounds.to; day++) {
      if (reserve(person, day)) {
        const first = Math.floor(day / WEEK) * WEEK;
        const duty = { start: first * DAY, end: (first + WEEK) * DAY };
        out.push({
          id: row + '/' + first + '/standby',
          row,
          person,
          label: 'Standby',
          kind: 'standby',
          duty,
          ...duty,
        });
        day = first + WEEK - 1;
        continue;
      }
      const offset = day * DAY;
      const duty = { start: offset + person.parts[0][2], end: offset + person.parts.at(-1)![3] };
      const id = row + '/' + day + '/';
      if (overview)
        out.push({ id: id + 'duty', row, person, label: 'Duty', kind: 'duty', duty, ...duty });
      else
        for (const [kind, label, start, end] of person.parts)
          out.push({
            id: id + label,
            row,
            person,
            kind,
            label,
            start: offset + start,
            end: offset + end,
            duty,
          });
    }
  }
  return out;
}
