import type { TimelineBar } from '@daxur-studios/ui';
import { fleet, flights, type Segment } from './data';
import { position, transfer } from './positioning';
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
  standby = false,
  station?: string,
) {
  return {
    id,
    label: id,
    role,
    ratings,
    shift,
    standby,
    station,
    days: shift === LATE ? LATE_DAYS : WEEK_DAYS,
  };
}
export type Member = ReturnType<typeof person>;
/** Seven UTC days in the sample rotation, starting on Sunday. */
const WEEK_DAYS = 7;
/** Late relief covers Sunday through Thursday in the fictional schedule. */
const LATE_DAYS = 5;

/** Resolve the same absolute duty window for the board, editor and move review. */
export function dutyWindow(person: Member, time: number) {
  const index = Math.floor(time / DAY);
  const weekday = ((index % WEEK_DAYS) + WEEK_DAYS) % WEEK_DAYS;
  if (weekday >= person.days) return null;
  const midnight = index * DAY;
  return { start: midnight + person.shift[0], end: midnight + person.shift[1] };
}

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
/** Daily sign-on reports in this fixture. Line crews start at their first published station. */
const bases = new Map(
  fleet.map((row) => [
    row.id,
    flights.find((f) => f.row === row.id && f.kind === 'leg')?.route?.from,
  ]),
);
export const team = [
  ...Object.entries(teams).flatMap(([row, [captain, officer]]) => [
    person(captain, 'Captain', [types.get(row)!], STANDARD, false, bases.get(row)),
    person(officer, 'First officer', [types.get(row)!], STANDARD, false, bases.get(row)),
  ]),
  person('Sam Dale', 'First officer', all, STANDARD, false, 'MAD'),
  person('Noor Hill', 'First officer', ['A320'], STANDARD, false, 'EDI'),
  person('Jan May', 'First officer', ['A321'], STANDARD, false, 'CDG'),
  person('Kai Wells', 'Captain', all, FULL, true, 'AMS'),
  person('Robin Shaw', 'First officer', all, FULL, true, 'LHR'),
  person('Sol Hunt', 'Captain', all, LATE, true, 'CDG'),
  person('Ray Lin', 'First officer', all, LATE, true),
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
  /** Short label for the sidebar, with full evidence kept in text. */
  summary?: string;
  kind: 'pair' | 'badge' | 'busy' | 'shift' | 'location';
  text: string;
  role?: Seat;
}

/** Index unfiltered bookings once per schedule revision. Even hidden rows reserve people. */
export class Dispatch {
  readonly bookings: Booking[] = [];
  private readonly duties = new Map<string, Segment[]>();
  readonly issues = new Map<string, Problem[]>();
  /** Drafts need all reservations, but only the affected flights need issue reports. */
  constructor(
    bars: readonly Segment[],
    inspect?: ReadonlyMap<string, Segment>,
    readonly locations = false,
  ) {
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

  /** Include bookings that began yesterday and all rows hidden by display filters. */
  work(row: string, start: number, end: number) {
    return (this.duties.get(row) ?? []).filter((leg) => leg.start < end && start < leg.end);
  }

  /** Resolve the itinerary from unfiltered duties even if a neighbour is offscreen. */
  journey(leg: Segment, id: string) {
    if (!this.locations) return undefined;
    const person = directory.get(id);
    const duty = person && dutyWindow(person, leg.start);
    if (!duty || !person || leg.start < duty.start || leg.end > duty.end) return undefined;
    return position(leg, this.work(id, duty.start, duty.end), duty, person.station);
  }

  /** Rebuild this person's inbound estimates, replacing any old direct link split by a draft. */
  transfers(person: Member, duty: { start: number; end: number }, work: Segment[]) {
    if (!this.locations) return [];
    return work.flatMap((leg) => {
      if (leg.start < duty.start || leg.start >= duty.end) return [];
      const link = position(leg, work, duty, person.station).inbound;
      const trip = transfer(link);
      return trip ? [{ ...trip, id: 'transfer/' + person.id + '/' + leg.id }] : [];
    });
  }

  /** Keep both changed seats' travel visible even when the other role is selected. */
  travelNotes(leg: Segment, pair: Pair) {
    return seats.flatMap((role) => {
      const journey = this.journey(leg, pair[role]);
      return (journey?.links ?? []).flatMap((link) => {
        const trip = transfer(link);
        return trip
          ? [
              pair[role] +
                ' · ' +
                trip.label +
                ' · ' +
                clock(trip.start) +
                '–' +
                clock(trip.end) +
                ' UTC',
            ]
          : [];
      });
    });
  }

  /** A removed flight may have carried the former assignee to a later, untouched departure. */
  release(
    leg: Segment,
    role: Seat,
    projected?: Dispatch,
    edited?: ReadonlyMap<string, Segment>,
  ): Problem | undefined {
    if (!this.locations) return;
    const id = assigned(leg)[role];
    const person = directory.get(id);
    const duty = person && dutyWindow(person, leg.start);
    if (!person || !duty) return;
    const old = this.work(id, duty.start, duty.end);
    const next = old.find((b) => b.id !== leg.id && b.start >= leg.end);
    if (!next || edited?.has(next.id)) return;
    const work = projected
      ? projected.work(id, duty.start, duty.end)
      : old.filter((b) => b.id !== leg.id);
    const link = position(next, work, duty, person.station).inbound;
    if (!link.reason || (link.other && edited?.has(link.other.id))) return;
    if (link.reason === position(next, old, duty, person.station).inbound.reason) return;
    return {
      kind: 'location',
      role,
      otherId: next.id,
      text: id + ' needs ' + next.code + ' · ' + link.reason,
    };
  }

  /** Explain this candidate independently of an issue on the opposite seat. */
  problem(leg: Segment, pair: Pair, role: Seat) {
    return this.check(leg, pair).find((problem) => !problem.role || problem.role === role);
  }

  reason(leg: Segment, pair: Pair, role: Seat) {
    return this.problem(leg, pair, role)?.text;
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
      const duty = dutyWindow(person, leg.start);
      if (!person.ratings.includes(type))
        problems.push({ kind: 'badge', role, text: 'Missing ' + type + ' qualification' });
      if (!duty || leg.start < duty.start || leg.end > duty.end)
        problems.push({
          kind: 'shift',
          role,
          text: duty
            ? 'Outside ' + clock(duty.start) + '–' + clock(duty.end) + ' shift'
            : 'Off duty',
        });
      if (this.locations && assigned(leg)[role] !== person.id) {
        const released = this.release(leg, role);
        if (released) problems.push(released);
      }
      const beforeClashes = problems.length;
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
      if (beforeClashes !== problems.length) continue;
      const journey = this.journey(leg, person.id);
      for (const link of journey?.links ?? []) {
        if (!link.reason) continue;
        problems.push({
          kind: 'location',
          role,
          otherId: link.other?.id,
          summary: link.reason,
          text:
            link.reason +
            ' · ' +
            (link === journey?.onward ? 'Next ' : '') +
            (link.other?.code ?? 'Shift start') +
            ' · ' +
            clock(link.ready) +
            '–' +
            clock(link.by) +
            (link.minutes ? ' · ' + link.minutes + 'm needed' : ''),
        });
      }
    }
    return problems;
  }
}
