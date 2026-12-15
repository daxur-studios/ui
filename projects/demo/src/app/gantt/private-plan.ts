import { DAY, HOUR, calendarDate, dateLabel, onDate } from './time';

/** A finite four-week planning exercise in UTC. Days are zero-based. */
export const WEEK = 7;
export const DAYS = 4 * WEEK;
const MARCH = onDate(0, '2027-03-01');
export const date = (day: number) => calendarDate(MARCH + day * DAY);
export const dayName = (day: number) => dateLabel(MARCH + day * DAY);
export const dayOf = (value: string) => (value ? (onDate(0, value) - MARCH) / DAY : NaN);

export const services = ['Owner', 'Fractional', 'Charter'] as const;
export type Service = (typeof services)[number];
export interface Jet {
  seats: number;
  id: string;
  label: string;
  detail: string;
  access: readonly Service[];
}
/** Fictional programme permissions, independent of whether the day is empty. */
export const jets: Jet[] = [
  { id: 'G-AV01', label: 'G-AV01', seats: 12, detail: 'Sole owner', access: ['Owner'] },
  { id: 'G-AV02', label: 'G-AV02', seats: 8, detail: 'Shared fleet', access: ['Fractional'] },
  {
    id: 'G-AV03',
    label: 'G-AV03',
    seats: 10,
    detail: 'Shared + charter',
    access: ['Fractional', 'Charter'],
  },
];
export const roles = ['Captain', 'First officer'] as const;
type Role = (typeof roles)[number];
export const people = [
  { id: 'Lea', label: 'Lea King', detail: 'Captain' },
  { id: 'Mia', label: 'Mia Dean', detail: 'Captain' },
  { id: 'Gus', label: 'Gus Bell', detail: 'First officer' },
  { id: 'Kai', label: 'Kai West', detail: 'First officer' },
] as const;
export type Person = (typeof people)[number];
export const coverage = ['Available', 'Away', 'Unknown'] as const;
export const activities = ['No duty', 'Flying', 'Standby', 'Training', 'Day off'] as const;
export interface Roster {
  coverage: (typeof coverage)[number];
  duty: (typeof activities)[number];
  from: string;
  to: string;
}
export interface Leg {
  day: number;
  route: string;
  from: string;
  to: string;
  seats: Partial<Record<Role, string>>;
}
export interface Trip {
  guests: number;
  id: string;
  service: Service;
  member?: string;
  tail: string;
  legs: Leg[];
}
/** Inclusive dates for one host-defined access policy per aircraft. */
export interface WindowDates {
  first: string;
  last: string;
}
/** Fixed programme rules for the three-jet exercise. */
export const policies = {
  owner: { tail: 'G-AV01', label: 'Owner reservations' },
  charter: { tail: 'G-AV03', label: 'Charter releases' },
} as const;
export type Policy = keyof typeof policies;
/** Each membership draws on one allowance across the entire pool. */
export interface Member {
  name: string;
  hours: number;
}
export interface Plan {
  trips: Trip[];
  roster: Record<string, Roster[]>;
  windows: Record<Policy, WindowDates[]>;
  members: Member[];
}
export const destinations = ['NCE', 'GVA', 'LBG', 'IBZ', 'MXP'] as const;
export function leg(
  day: number,
  route: string,
  from: string,
  to: string,
  captain = '',
  officer = '',
): Leg {
  return { day, route, from, to, seats: { Captain: captain, 'First officer': officer } };
}
/** March fixtures deliberately leave an approved charter jet occupied by a flexible booking. */
export function samplePlan(): Plan {
  const roster: Plan['roster'] = {};
  for (const person of people) {
    roster[person.id] = Array.from({ length: DAYS }, (_, day) => ({
      coverage: day < 2 * WEEK ? 'Available' : 'Unknown',
      duty: 'No duty',
      from: '07:00',
      to: '18:00',
    }));
    for (const day of person.id === 'Lea' || person.id === 'Gus' ? [0, 1, 3, 9] : [1, 4, 6]) {
      roster[person.id][day].duty = 'Flying';
    }
  }
  roster['Mia'][2].duty = 'Training';
  roster['Lea'][4].duty = 'Standby';
  roster['Gus'][5].duty = 'Day off';
  roster['Kai'][1].duty = 'Standby';
  return {
    roster,
    windows: {
      owner: [{ first: date(5), last: date(6) }],
      charter: [
        { first: date(1), last: date(3) },
        { first: date(7), last: date(11) },
      ],
    },
    members: [
      { name: 'Aster', hours: 3 },
      { name: 'Linden', hours: 8 },
    ],
    trips: [
      {
        id: 'O12',
        guests: 5,
        service: 'Owner',
        tail: 'G-AV01',
        legs: [
          leg(0, 'FAB → NCE', '09:00', '11:00', 'Lea', 'Gus'),
          leg(3, 'NCE → FAB', '14:00', '16:00', 'Lea', 'Gus'),
        ],
      },
      {
        id: 'F24',
        member: 'Aster',
        guests: 6,
        service: 'Fractional',
        tail: 'G-AV03',
        legs: [leg(1, 'FAB → GVA', '10:00', '11:40', 'Lea', 'Gus')],
      },
      {
        id: 'C31',
        guests: 9,
        service: 'Charter',
        tail: '',
        legs: [leg(1, 'FAB → LBG', '09:30', '10:40')],
      },
      {
        id: 'F26',
        member: 'Linden',
        guests: 4,
        service: 'Fractional',
        tail: 'G-AV02',
        legs: [
          leg(4, 'FAB → IBZ', '08:00', '10:30', 'Mia', 'Kai'),
          leg(6, 'IBZ → FAB', '12:00', '14:30', 'Mia'),
        ],
      },
      {
        id: 'O18',
        guests: 8,
        service: 'Owner',
        tail: 'G-AV01',
        legs: [leg(9, 'FAB → MXP', '08:00', '10:00')],
      },
    ],
  };
}
/** Count scheduled leg minutes only. Layovers never consume flying hours. */
export function flyingMinutes(trip: Trip) {
  const minutes = (time: string) => {
    const [hours, mins] = time.split(':').map(Number);
    return hours * HOUR + mins;
  };
  return trip.legs.reduce((sum, leg) => sum + minutes(leg.to) - minutes(leg.from), 0);
}
/** Keep balances above 24 hours readable without wrapping at midnight. */
export function duration(minutes: number) {
  const rest = minutes % HOUR;
  if (minutes > 0 && minutes < HOUR) return minutes + 'm';
  return Math.floor(minutes / HOUR) + 'h' + (rest ? ' ' + rest + 'm' : '');
}
/** Derive the ledger on demand, excluding a replaced booking to avoid charging twice. */
export function balance(plan: Plan, member: Member, exclude?: string) {
  const trips = plan.trips.filter(
    (t) => t.service === 'Fractional' && t.member === member.name && t.tail && t.id !== exclude,
  );
  const used = trips.reduce((sum, t) => sum + flyingMinutes(t), 0);
  return { trips, used, left: member.hours * HOUR - used };
}
/** Windows grant permission independently of physical occupancy. */
export function covered(plan: Plan, policy: Policy, day: number) {
  const value = date(day);
  return plan.windows[policy].some((w) => w.first <= value && value <= w.last);
}
/** Show the first affected date, including a missing date between the legs. */
function accessIssue(plan: Plan, trip: Trip, jet: Jet) {
  for (let day = trip.legs[0].day; day <= trip.legs.at(-1)!.day; day++) {
    if (jet.id === policies.owner.tail && covered(plan, 'owner', day))
      return 'Owner reservation · ' + dayName(day);
    if (trip.service === 'Charter' && !covered(plan, 'charter', day))
      return 'No charter release · ' + dayName(day);
  }
  if (trip.service === 'Fractional') {
    const member = plan.members.find((m) => m.name === trip.member);
    if (!member) return 'Choose a membership';
    const short = flyingMinutes(trip) - balance(plan, member, trip.id).left;
    if (short > 0) return duration(short) + ' over allowance';
  }
  return '';
}
/** Reject changes to access terms that strand any existing trip, even offscreen. */
export function reviewTerms(plan: Plan, terms: Pick<Plan, 'windows' | 'members'>) {
  const next = { ...plan, ...terms };
  const issues: string[] = [];
  for (const policy of ['owner', 'charter'] as const) {
    const dates = terms.windows[policy];
    for (const [i, w] of dates.entries()) {
      const first = dayOf(w.first),
        last = dayOf(w.last);
      if (!(
        first >= 0 &&
        first <= last &&
        last < DAYS &&
        date(first) === w.first &&
        date(last) === w.last
      ))
        issues.push(
          policies[policy].label +
            ' · Range ' +
            (i + 1) +
            ' needs dates within 1–28 March in order.',
        );
      else if (dates.slice(0, i).some((other) => w.first <= other.last && other.first <= w.last))
        issues.push(policies[policy].label + ' · Range ' + (i + 1) + ' overlaps an earlier range.');
    }
  }
  for (const member of terms.members) {
    if (!Number.isSafeInteger(member.hours) || member.hours < 0)
      issues.push(member.name + ' · Enter whole hours of zero or more.');
    else {
      const { left, trips } = balance(next, member);
      if (left < 0)
        issues.push(
          member.name +
            ' · ' +
            trips.map((t) => t.id).join(', ') +
            ' · ' +
            duration(-left) +
            ' over allowance',
        );
    }
  }
  for (const trip of next.trips) {
    if (!trip.tail || trip.service === 'Fractional') continue;
    const jet = jets.find((j) => j.id === trip.tail)!;
    const issue = accessIssue(next, trip, jet);
    if (issue) issues.push(trip.id + ' · ' + issue);
  }
  return { plan: issues.length ? plan : next, issues };
}
/** Reserve whole dates including nights away. This is an intentionally conservative demo policy. */
export function aircraftIssue(plan: Plan, trip: Trip, jet: Jet) {
  if (!jet.access.includes(trip.service)) return jet.detail + ' only';
  if (trip.guests > jet.seats) return 'Too small for ' + trip.guests + ' guests';
  const conflict = plan.trips.find(
    (other) =>
      other.id !== trip.id &&
      other.tail === jet.id &&
      other.legs[0].day <= trip.legs.at(-1)!.day &&
      trip.legs[0].day <= other.legs.at(-1)!.day,
  );
  return conflict ? 'Held by ' + conflict.id : accessIssue(plan, trip, jet);
}
export function dutyIssue(row: Roster, flight: Leg) {
  if (row.coverage !== 'Available') return row.coverage;
  if (row.duty !== 'Flying') return row.duty;
  return row.from > flight.from || row.to < flight.to ? 'Outside duty' : '';
}
export function bookings(plan: Plan, person: Person, day: number) {
  return plan.trips.flatMap((trip) =>
    trip.legs
      .filter((item) => item.day === day && item.seats[person.detail] === person.id)
      .map((item) => ({ trip, item })),
  );
}
export function crewIssue(plan: Plan, person: Person, trip: Trip, flight: Leg) {
  const clash = bookings(plan, person, flight.day).find(
    (b) => b.trip.id !== trip.id && b.item.from < flight.to && flight.from < b.item.to,
  );
  return clash ? 'Flying ' + clash.trip.id : dutyIssue(plan.roster[person.id][flight.day], flight);
}
/** Keep duty and availability edits independent. Reject any range that would invalidate a booking. */
export function reviseRoster(
  plan: Plan,
  person: Person,
  first: number,
  last: number,
  change: Partial<Roster>,
) {
  const rows = plan.roster[person.id].slice();
  const issues: string[] = [];
  if (
    !Number.isInteger(first) ||
    !Number.isInteger(last) ||
    first < 0 ||
    last >= DAYS ||
    first > last
  )
    return { issues: ['Choose dates from 1 to 28 March in order.'], plan };
  for (let day = first; day <= last; day++) {
    const row = { ...rows[day], ...change };
    if (!['No duty', 'Day off'].includes(row.duty) && (!row.from || !row.to || row.from >= row.to))
      return { issues: ['Enter a start before the end on the same day.'], plan };
    for (const { trip, item } of bookings(plan, person, day)) {
      const reason = dutyIssue(row, item);
      if (reason) issues.push(dayName(day) + ' · ' + trip.id + ' · ' + reason);
    }
    rows[day] = row;
  }
  return {
    issues,
    plan: issues.length ? plan : { ...plan, roster: { ...plan.roster, [person.id]: rows } },
  };
}
