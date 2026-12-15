import { expect, it } from 'vitest';
import {
  aircraftIssue,
  balance,
  duration,
  flyingMinutes,
  leg,
  reviewTerms,
  crewIssue,
  date,
  dayOf,
  jets,
  people,
  reviseRoster,
  samplePlan,
} from './private-plan';

it('blocks a hold even between owner legs and rechecks hidden bookings when moving the hold', () => {
  const plan = samplePlan();
  const trip = {
    ...plan.trips[0],
    legs: [leg(4, 'Out', '09:00', '10:00'), leg(7, 'Back', '11:00', '12:00')],
  };
  expect(aircraftIssue(plan, trip, jets[0])).toContain('Owner reservation · Sat 6 Mar');
  const draft = structuredClone(plan);
  draft.windows.owner[0].last = date(9);
  draft.members[0].hours = 1;
  const review = reviewTerms(plan, { windows: draft.windows, members: draft.members });
  expect(review.issues).toEqual([
    'Aster · F24 · 40m over allowance',
    'O18 · Owner reservation · Wed 10 Mar',
  ]);
  expect(review.plan).toBe(plan);
});
it('requires charter coverage through layovers, accepting adjacent windows and rejecting gaps', () => {
  const plan = samplePlan();
  const charter = plan.trips[2];
  charter.legs = [leg(2, 'Out', '09:00', '10:00'), leg(7, 'Back', '11:00', '12:00')];
  expect(aircraftIssue(plan, charter, jets[2])).toContain('No charter release · Fri 5 Mar');
  plan.windows.charter.push({ first: date(4), last: date(6) });
  expect(aircraftIssue(plan, charter, jets[2])).toBe('');
  charter.tail = jets[2].id;
  const review = reviewTerms(plan, {
    members: plan.members,
    windows: { ...plan.windows, charter: [] },
  });
  expect(review.plan).toBe(plan);
  expect(review.issues).toEqual(['C31 · No charter release · Wed 3 Mar']);
});
it('rejects missing, inverted, overlapping and out-of-range dates and invalid allowances', () => {
  const plan = samplePlan();
  for (const [first, last] of [
    ['', date(1)],
    [date(5), date(4)],
    [date(6), date(7)],
    [date(-1), date(0)],
    [date(27), date(28)],
  ]) {
    const draft = structuredClone(plan.windows);
    draft.owner.push({ first, last });
    expect(
      reviewTerms(plan, { windows: draft, members: plan.members }).issues.length,
    ).toBeGreaterThan(0);
  }
  for (const hours of [-1, 2.1, NaN]) {
    const members = structuredClone(plan.members);
    members[0].hours = hours;
    expect(reviewTerms(plan, { windows: plan.windows, members }).issues[0]).toContain(
      'whole hours',
    );
  }
});
it('debits each membership for assigned legs once, including an exact last minute', () => {
  const plan = samplePlan();
  const [aster, linden] = plan.members;
  const f = plan.trips[1];
  expect(balance(plan, aster).left).toBe(80);
  expect(flyingMinutes(plan.trips[3])).toBe(300);
  expect(balance(plan, linden).left).toBe(180);
  expect(aircraftIssue(plan, f, jets[1])).toBe('');
  const trip = { ...f, id: 'extra', tail: '', legs: [leg(2, 'Out', '10:00', '11:20')] };
  plan.trips.push(trip);
  expect(balance(plan, aster).left).toBe(80);
  expect(aircraftIssue(plan, trip, jets[1])).toBe('');
  trip.legs[0].to = '11:21';
  expect(aircraftIssue(plan, trip, jets[1])).toContain('over allowance');
  trip.legs[0].to = '11:20';
  trip.tail = jets[1].id;
  expect(balance(plan, aster).left).toBe(0);
  expect(aircraftIssue(plan, trip, jets[2])).toBe('');
  expect(duration(1501)).toBe('25h 1m');
});

it('separates owner access, pool access, charter approval and cabin size', () => {
  const plan = samplePlan();
  const [owner, member, charter] = plan.trips;
  expect(jets.map((j) => aircraftIssue(plan, owner, j))).toEqual([
    '',
    'Shared fleet only',
    'Shared + charter only',
  ]);
  expect(aircraftIssue(plan, member, jets[1])).toBe('');
  expect(aircraftIssue(plan, { ...member, guests: 9 }, jets[1])).toBe('Too small for 9 guests');
  expect(aircraftIssue(plan, charter, jets[2])).toBe('Held by F24');
  member.tail = jets[1].id;
  expect(aircraftIssue(plan, charter, jets[2])).toBe('');
});
it('reserves the days between legs even when no one is flying that jet', () => {
  const plan = samplePlan();
  const other = { ...plan.trips[2], service: 'Owner' as const };
  expect(aircraftIssue(plan, other, jets[0])).toBe('Held by O12');
  expect(aircraftIssue(plan, { ...other, legs: [{ ...other.legs[0], day: 4 }] }, jets[0])).toBe('');
});
it('rechecks overlapping assignments and precise duty boundaries for each seat', () => {
  const plan = samplePlan(),
    trip = plan.trips[2],
    flight = trip.legs[0];
  expect(people.map((p) => crewIssue(plan, p, trip, flight))).toEqual([
    'Flying F24',
    '',
    'Flying F24',
    'Standby',
  ]);
  const row = plan.roster['Mia'][1];
  row.from = flight.from;
  row.to = flight.to;
  expect(crewIssue(plan, people[1], trip, flight)).toBe('');
  row.to = '10:39';
  expect(crewIssue(plan, people[1], trip, flight)).toBe('Outside duty');
});
it('retains unscheduled duties and rejects a whole change if any leg is affected', () => {
  const plan = samplePlan();
  const result = reviseRoster(plan, people[0], 0, 5, { coverage: 'Away' });
  expect(result.issues).toHaveLength(3);
  expect(result.plan).toBe(plan);
  const next = reviseRoster(plan, people[0], 4, 5, { coverage: 'Away' });
  expect(next.plan.roster['Lea'][4]).toMatchObject({ coverage: 'Away', duty: 'Standby' });
  expect(plan.roster['Lea'][4].coverage).toBe('Available');
  expect(next.plan.roster['Lea'][6].coverage).toBe('Available');
});
it('unknown coverage is distinct from an empty diary or known availability', () => {
  const plan = samplePlan();
  const day = dayOf('2027-03-28');
  expect(date(day)).toBe('2027-03-28');
  const flight = { ...plan.trips[2].legs[0], day };
  const revised = reviseRoster(plan, people[0], day, day, { duty: 'Flying' });
  expect(crewIssue(revised.plan, people[0], plan.trips[2], flight)).toBe('Unknown');
  const covered = reviseRoster(revised.plan, people[0], day, day, { coverage: 'Available' });
  expect(crewIssue(covered.plan, people[0], plan.trips[2], flight)).toBe('');
  for (const end of [day - 1, day + 1, dayOf('')])
    expect(reviseRoster(plan, people[0], day, end, { coverage: 'Away' }).plan).toBe(plan);
});
