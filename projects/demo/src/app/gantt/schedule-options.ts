import { fleet } from './data';
import { assigned, seats } from './dispatch';
import { addFerry, alternatives, type Assessment, type Draft } from './proposal';
import { DAY, HOUR } from './time';

/** Bound the work of this local example even with a large selection. */
export const MAX_LEGS = 4;
/** Offer same-day choices without silently advancing the requested departure. */
const DELAYS = [0, HOUR / 4, HOUR / 2, HOUR];
/** Keep the review readable on a phone. */
const LIMIT = 3;

/** Use the same saved baseline for both the shortlist and the two detailed columns. */
export function totals(plan: Assessment) {
  const changes = plan.edits.filter((e) => e.before.row !== e.after.row).length;
  const swaps = plan.edits.reduce(
    (n, e) =>
      n +
      (e.after.kind === 'leg'
        ? seats.filter((role) => assigned(e.before)[role] !== assigned(e.after)[role]).length
        : 0),
    0,
  );
  const minutes = plan.additions.reduce((n, b) => n + b.end - b.start, 0);
  return { changes, swaps, minutes };
}

export type CheckPlan = (draft: Draft) => Assessment;
export type ScheduleOption = ReturnType<typeof totals> & {
  draft: Draft;
  row: string;
  start: number;
  delay: number;
};

/** A transparent ordering without invented monetary values for crew or passenger disruption. */
export function rank(a: ScheduleOption, b: ScheduleOption) {
  return (
    a.minutes - b.minutes ||
    a.swaps - b.swaps ||
    a.delay - b.delay ||
    a.changes - b.changes ||
    a.row.localeCompare(b.row)
  );
}

/** Keep the group intact. Changing a mixed rotation or a manually placed ferry needs a planner. */
export function searchable(draft: Draft, plan: Assessment) {
  return (
    !!plan.rotations &&
    !draft.anchorOnly &&
    !draft.ferries.length &&
    plan.edits.length > 0 &&
    plan.edits.length <= MAX_LEGS &&
    plan.edits.every(
      ({ after, action }) =>
        action === 'move' && after.kind === 'leg' && after.row === plan.proposal.after.row,
    )
  );
}

/** Try the first available crew for each gap, rechecking the whole schedule after every choice. */
function candidate(
  source: Draft,
  base: Assessment,
  row: string,
  delay: number,
  check: CheckPlan,
): ScheduleOption | undefined {
  const rows = new Map(source.rows);
  for (const { after } of base.edits) rows.set(after.id, row);
  let draft: Draft = { ...source, rows, adjustment: source.adjustment + delay };
  let plan = check(draft);
  // Returning to the saved time can remove an included follower from projectDraft.
  if (
    plan.blockers.length ||
    plan.edits.length !== base.edits.length ||
    plan.edits.some(
      ({ after }, i) =>
        after.id !== base.edits[i].after.id || after.start !== base.edits[i].after.start + delay,
    )
  )
    return;
  for (const { gap } of plan.impacts) {
    if (!gap.slot) return;
    draft = addFerry(draft, gap);
  }
  if (draft.ferries.length) plan = check(draft);
  for (const { after } of plan.edits) {
    if (!plan.dispatch.issues.get(after.id)?.length) continue;
    if (source.crews.has(after.id)) return;
    const choice = alternatives(plan.dispatch, after)[0];
    if (!choice) return;
    draft = { ...draft, crews: new Map(draft.crews).set(after.id, choice.pair) };
    plan = check(draft);
  }
  for (const ferry of draft.ferries) {
    const choice = alternatives(plan.dispatch, ferry.leg)[0];
    if (!choice) return;
    draft = {
      ...draft,
      ferries: draft.ferries.map((f) =>
        f === ferry ? { ...f, leg: { ...f.leg, crew: choice.pair } } : f,
      ),
    };
    plan = check(draft);
  }
  if (plan.count || !plan.changed || plan.impacts.length) return;
  if (
    !delay &&
    row === base.proposal.after.row &&
    !draft.ferries.length &&
    draft.crews === source.crews
  )
    return;
  return { draft, row, delay, start: plan.proposal.after.start, ...totals(plan) };
}

/** Check only on request. Yield between aircraft so the planner can keep editing or cancel. */
export async function findSchedules(
  source: Draft,
  base: Assessment,
  check: CheckPlan,
  current: () => boolean = () => true,
) {
  if (!searchable(source, base)) return [];
  const options: ScheduleOption[] = [];
  const start = base.proposal.after.start;
  for (const { id } of fleet) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (!current()) return [];
    for (const delay of DELAYS) {
      if (Math.floor((start + delay) / DAY) !== Math.floor(start / DAY)) continue;
      const option = candidate(source, base, id, delay, check);
      if (option) options.push(option);
    }
  }
  // Reserve room for genuinely different aircraft before filling spare places with later times.
  const best = new Map<string, ScheduleOption>();
  for (const option of options.sort(rank)) if (!best.has(option.row)) best.set(option.row, option);
  const picks = [...best.values()].slice(0, LIMIT);
  for (const option of options) {
    if (picks.length === LIMIT) break;
    if (!picks.includes(option)) picks.push(option);
  }
  return picks.sort(rank);
}
