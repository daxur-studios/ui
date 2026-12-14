import type { TimelineBar } from '@daxur-studios/ui';
import { fleet, flights, type Segment } from './data';
import { DAY, HOUR, clock } from './time';

/** A fictional two-seat team. The labels are sample data, not eligibility rules. */
export const seats = ['Captain', 'First officer'] as const;
export type Seat = (typeof seats)[number];
export type Pair = Record<Seat, string>;
/** Availability repeats daily in the same UTC minutes as the flight schedule. */
const STANDARD = [5 * HOUR, 17 * HOUR] as const;
/** Relief crew can cover the full sample day, including early edits. */
const FULL = [0, DAY] as const;
/** A second, late shift makes time constraints visible in the picker. */
const LATE = [11 * HOUR, 21 * HOUR] as const;
const types = new Map(fleet.map((r) => [r.id, r.group]));
const all = [...new Set(types.values())];

function person(
  id: string,
  role: Seat,
  ratings = all,
  shift: readonly [number, number] = STANDARD,
) {
  return { id, label: id, role, ratings, shift };
}
export type Member = ReturnType<typeof person>;
/** Published pairs stay with their flight when it changes aircraft. */
const teams: Record<string, [string, string]> = {
  'G-AX01': ['Ada Ross', 'Ben Lee'],
  'G-AX02': ['Lea King', 'Gus Bell'],
  'G-AX03': ['Nico Hall', 'Ana West'],
  'G-AX04': ['Mia Dean', 'Kit Park'],
  'G-AX05': ['Iris Gray', 'Eli Ford'],
  'G-AX06': ['Jon Lake', 'Bea Cook'],
  'G-AX07': ['Ian Stone', 'Tara Kim'],
  'G-AX08': ['Gia Reid', 'Ren Chen'],
  'G-AX09': ['Eva Ward', 'Max Cole'],
  'G-AX10': ['Luis Cruz', 'Ria Lane'],
};
/** Fictional substitutions in the published schedule, including two rating gaps. */
const cover = new Map([
  ['DX 105', 'Sam Dale'],
  ['DX 612', 'Sam Dale'],
  ['DX 220', 'Noor Hill'],
  ['DX 406', 'Jan May'],
]);
const published = new Map(
  flights
    .filter((f) => f.kind === 'leg')
    .map((f) => {
      const [captain, officer] = teams[f.row];
      return [f.code, { Captain: captain, 'First officer': cover.get(f.code) ?? officer }];
    }),
);
/** Illustrate a restricted pairing without exposing a personal reason. */
const restricted = new Set(['Ada Ross', 'Iris Gray']);
export const team = [
  ...Object.entries(teams).flatMap(([row, [captain, officer]]) => [
    person(captain, 'Captain', [types.get(row)!]),
    person(officer, 'First officer', [types.get(row)!]),
  ]),
  person('Sam Dale', 'First officer'),
  person('Noor Hill', 'First officer', ['A320']),
  person('Jan May', 'First officer', ['A321']),
  person('Kai Wells', 'Captain', all, FULL),
  person('Robin Shaw', 'First officer', all, FULL),
  person('Sol Hunt', 'Captain', all, LATE),
  person('Ray Lin', 'First officer', all, LATE),
];
const directory = new Map(team.map((m) => [m.id, m]));
export function assigned(leg: Segment): Pair {
  return leg.crew ?? published.get(leg.code)!;
}
export interface Booking extends TimelineBar {
  leg: Segment;
  role: Seat;
}
export interface Problem {
  /** Distinguish clashes with different occurrences of the same flight number. */
  otherId?: string;
  kind: 'pair' | 'badge' | 'busy' | 'shift';
  text: string;
  role?: Seat;
}

/** Index unfiltered bookings once per schedule revision. Even hidden rows reserve people. */
export class Dispatch {
  readonly bookings: Booking[] = [];
  private readonly duties = new Map<string, Segment[]>();
  readonly issues = new Map<string, Problem[]>();
  /** Drafts need all reservations, but only the affected flights need issue reports. */
  constructor(bars: readonly Segment[], inspect?: ReadonlyMap<string, Segment>) {
    for (const leg of bars) {
      if (leg.kind !== 'leg') continue;
      for (const role of seats) {
        const row = assigned(leg)[role];
        const list = this.duties.get(row) ?? [];
        list.push(leg);
        this.duties.set(row, list);
        this.bookings.push({
          id: role + '/' + leg.id,
          row,
          role,
          leg,
          start: leg.start,
          end: leg.end,
          label: leg.code + ' · ' + leg.label,
        });
      }
    }
    for (const list of this.duties.values()) list.sort((a, b) => a.start - b.start);
    for (const leg of inspect?.values() ?? bars)
      if (leg.kind === 'leg') this.issues.set(leg.id, this.check(leg, assigned(leg)));
  }

  /** Half-open intervals let adjacent legs meet at a common boundary. */
  check(leg: Segment, pair: Pair): Problem[] {
    const problems: Problem[] = [];
    const type = types.get(leg.row)!;
    if (pair['First officer'] === 'Sam Dale' && restricted.has(pair.Captain))
      problems.push({ kind: 'pair', text: 'Pairing restriction' });
    for (const role of seats) {
      const person = directory.get(pair[role]);
      if (!person || person.role !== role) {
        problems.push({ kind: 'badge', role, text: 'Choose a ' + role.toLowerCase() });
        continue;
      }
      const day = Math.floor(leg.start / DAY) * DAY;
      const [start, end] = person.shift;
      if (!person.ratings.includes(type))
        problems.push({ kind: 'badge', role, text: 'Missing ' + type + ' qualification' });
      if (leg.start < day + start || leg.end > day + end)
        problems.push({
          kind: 'shift',
          role,
          text: 'Outside ' + clock(start) + '–' + clock(end) + ' shift',
        });
      for (const clash of this.duties.get(person.id) ?? []) {
        if (clash.start >= leg.end) break;
        if (clash.id === leg.id || clash.end <= leg.start) continue;
        problems.push({
          kind: 'busy',
          otherId: clash.id,
          role,
          text: 'Busy · ' + clash.code + ' ' + clock(clash.start) + '–' + clock(clash.end),
        });
      }
    }
    return problems;
  }
}
