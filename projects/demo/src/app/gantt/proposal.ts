import type { Gap, Rotations } from './rotations';
import type {
  TimelineEdit,
  TimelineLink,
  TimelineProposal,
  TimelineAvailabilityConflict,
  TimelineClosure,
} from '@daxur-studios/ui';
import { type Segment } from './data';
import { assigned, Dispatch, seats, team, type Pair, type Problem } from './dispatch';
import { DAY, clock, dateLabel } from './time';

/** Standby represents crew availability and does not reserve an aircraft. */
export function reservesAircraft(bar: Segment) {
  return bar.kind !== 'standby';
}

/** Use the same rule for slot checks and capacity totals. */
export function occupiesAircraft(a: Segment, b: Segment) {
  return reservesAircraft(a) && reservesAircraft(b);
}

/** Freeze the requested group separately from later choices about linked work and crew. */
export interface Draft {
  version: number;
  request: TimelineProposal<Segment>;
  followers: readonly Segment[];
  included: ReadonlySet<string>;
  rows: ReadonlyMap<string, string>;
  crews: ReadonlyMap<string, Pair>;
  adjustment: number;
  /** The receiving flight is only a reference when filling a published gap. */
  anchorOnly?: boolean;
  ferries: readonly Ferry[];
}

/** Preserve both neighbours and the actual slot the planner reviewed across later edits. */
export interface Ferry {
  previous: string;
  next: string;
  leg: Segment;
}

/** Make an explicit, unstaffed draft addition. Neither seat is silently taken from another flight. */
export function addFerry(draft: Draft, gap: Gap): Draft {
  if (
    !gap.slot ||
    !gap.previous.route ||
    !gap.next.route ||
    draft.ferries.some((f) => f.next === gap.next.id)
  )
    return draft;
  let sequence = 1;
  const prefix = 'PF ' + (draft.version + 1) + '-';
  while (draft.ferries.some((f) => f.leg.code === prefix + sequence)) sequence++;
  const code = prefix + sequence;
  const day = Math.floor(gap.slot.start / DAY);
  const leg: Segment = {
    id: day ? day + '/' + code : code,
    code,
    row: gap.next.row,
    start: gap.slot.start,
    end: gap.slot.end,
    label: gap.route,
    route: { from: gap.previous.route.to, to: gap.next.route.from },
    crew: { Captain: '', 'First officer': '' },
    kind: 'leg',
    positioning: true,
    inserted: true,
    movable: true,
    resizable: false,
  };
  return {
    ...draft,
    ferries: [...draft.ferries, { previous: gap.previous.id, next: gap.next.id, leg }],
  };
}

export function draftFor(
  request: TimelineProposal<Segment>,
  followers: readonly Segment[] = [],
  version = 0,
): Draft {
  return {
    version,
    request,
    followers,
    included: new Set(),
    rows: new Map(),
    crews: new Map(),
    adjustment: 0,
    ferries: [],
  };
}

/** Keep the exact target edge. Recompute group offsets from the latest schedule for explicit review. */
export function refreshDraft(
  draft: Draft,
  bars: readonly Segment[],
  version: number,
): Draft | null {
  const latest = new Map(bars.map((bar) => [bar.id, bar]));
  const { request, followers } = draft;
  const edits = [request, ...request.related];
  if (edits.some((e) => !latest.has(e.before.id)) || followers.some((b) => !latest.has(b.id)))
    return null;
  if (draft.anchorOnly) {
    const anchor = latest.get(request.before.id)!;
    return { ...draft, version, request: { ...request, before: anchor, after: anchor } };
  }
  const edge = request.action === 'end' ? 'end' : 'start';
  const delta = request.after[edge] - latest.get(request.before.id)![edge];
  const update = (edit: TimelineEdit<Segment>): TimelineEdit<Segment> => {
    const before = latest.get(edit.before.id)!;
    return {
      before,
      action: edit.action,
      after: {
        ...before,
        row: edit.before.row === edit.after.row ? before.row : edit.after.row,
        start: before.start + (edit.action === 'end' ? 0 : delta),
        end: before.end + (edit.action === 'start' ? 0 : delta),
      },
    };
  };
  return {
    ...draft,
    version,
    request: {
      ...update(request),
      related: request.related.map(update),
      groupSize: request.groupSize,
    },
    followers: followers.map((bar) => latest.get(bar.id)!),
  };
}

/** Preserve the drag's offsets. Only explicitly included successors inherit the end delta. */
export function projectDraft(draft: Draft): TimelineProposal<Segment> {
  const { request, adjustment, included, followers, rows, crews } = draft;
  const edit = ({ before, after, action }: TimelineEdit<Segment>): TimelineEdit<Segment> => ({
    before,
    action,
    after: {
      ...after,
      row: rows.get(before.id) ?? after.row,
      crew: crews.get(before.id) ?? after.crew,
      start: after.start + (action === 'end' ? 0 : adjustment),
      end: after.end + (action === 'start' ? 0 : adjustment),
    },
  });
  const primary = edit(request);
  const related = request.related.map(edit);
  const delta = request.after.end - request.before.end;
  if (primary.after.end !== primary.before.end)
    for (const before of followers) {
      if (!included.has(before.id)) continue;
      related.push(
        edit({
          before,
          after: { ...before, start: before.start + delta, end: before.end + delta },
          action: 'move',
        }),
      );
    }
  return { ...primary, related, groupSize: request.groupSize };
}

/** Display dates where the same flight number recurs and make a midnight crossing unambiguous. */
export function interval(bar: Pick<Segment, 'start' | 'end'>) {
  const endDay =
    Math.floor(bar.end / DAY) === Math.floor(bar.start / DAY) ? '' : dateLabel(bar.end) + ' ';
  return dateLabel(bar.start) + ' · ' + clock(bar.start) + '–' + endDay + clock(bar.end);
}

function issueKey(issue: Problem, pair: Pair) {
  return [
    issue.kind,
    issue.role,
    issue.role ? pair[issue.role] : pair.Captain + '/' + pair['First officer'],
    issue.text,
    issue.otherId,
  ].join('|');
}

/** Rank entire pairs against every tentative booking. Prefer retaining a current crew member. */
export function alternatives(dispatch: Dispatch, leg: Segment) {
  const current = assigned(leg);
  const choices: { pair: Pair; changed: number; travel: number }[] = [];
  for (const captain of team) {
    if (captain.role !== 'Captain') continue;
    for (const officer of team) {
      if (officer.role !== 'First officer') continue;
      const pair = { Captain: captain.id, 'First officer': officer.id };
      const changed = seats.filter((role) => current[role] !== pair[role]).length;
      if (changed && !dispatch.check(leg, pair).length)
        choices.push({
          pair,
          changed,
          travel: seats.reduce(
            (sum, role) => sum + (dispatch.journey(leg, pair[role])?.minutes ?? 0),
            0,
          ),
        });
    }
  }
  return choices.sort((a, b) => a.changed - b.changed || a.travel - b.travel);
}

/** Check the whole replacement snapshot. Unrelated published issues never block this operation. */
export function assess(
  proposal: TimelineProposal<Segment>,
  bars: readonly Segment[],
  links: readonly TimelineLink[],
  original: Dispatch,
  slots: readonly TimelineAvailabilityConflict[] = [],
  closures: readonly TimelineClosure[] = [],
  rotations?: Rotations,
  draft?: Pick<Draft, 'ferries' | 'anchorOnly'>,
) {
  const edits = draft?.anchorOnly ? [] : [proposal, ...proposal.related];
  const saved = new Map(bars.map((bar) => [bar.id, bar]));
  const replacements = new Map(edits.map((edit) => [edit.after.id, edit.after]));
  const lookup = (id: string) => replacements.get(id) ?? saved.get(id);
  const schedule = bars.map((bar) => replacements.get(bar.id) ?? bar);
  const clashes = new Set<string>();
  const blockers: string[] = [];
  const scope = new Set([proposal.before.id, ...replacements.keys()]);
  const requested = draft?.ferries ?? [];
  const gaps = requested.length ? (rotations?.compare(schedule, scope) ?? []) : [];
  const additions: Segment[] = [];
  for (const { previous, next, leg } of requested) {
    const gap = gaps.find((i) => i.gap.next.id === next)?.gap;
    if (
      !gap?.slot ||
      gap.previous.id !== previous ||
      leg.row !== gap.next.row ||
      gap.slot.start !== leg.start ||
      gap.slot.end !== leg.end ||
      leg.route?.from !== gap.previous.route?.to ||
      leg.route?.to !== gap.next.route?.from ||
      saved.has(leg.id) ||
      replacements.has(leg.id) ||
      additions.some((a) => a.row === leg.row && a.start < leg.end && leg.start < a.end)
    ) {
      blockers.push(
        leg.code + ' · Connection or slot changed. Remove this ferry and review the latest gap.',
      );
      continue;
    }
    additions.push(leg);
    replacements.set(leg.id, leg);
    schedule.push(leg);
  }
  const dispatch = new Dispatch(schedule, replacements, original.locations);
  for (const leg of additions) {
    const pair = assigned(leg);
    if (!pair.Captain || !pair['First officer']) blockers.push(leg.code + ' · Choose a crew pair');
    else
      for (const issue of dispatch.issues.get(leg.id) ?? []) {
        if (issue.otherId) clashes.add(issue.otherId);
        blockers.push(leg.code + ' · ' + (issue.role ? pair[issue.role] + ' · ' : '') + issue.text);
      }
  }
  const issues = edits.map(({ before, after, action }) => {
    if (saved.get(before.id) !== before)
      blockers.push(before.code + ' · Schedule changed. Review the latest booking.');
    if (!(action === 'move' ? before.movable : before.resizable))
      blockers.push(before.code + ' · Locked');
    if (after.end <= after.start || after.end - after.start > DAY)
      blockers.push(before.code + ' · Choose a duration between 1 minute and 24 hours');
    if (after.kind !== 'leg') return [];
    for (const role of seats) {
      const lost = original.release(before, role, dispatch, replacements);
      if (lost) blockers.push(before.code + ' · ' + lost.text);
    }
    const prior = new Set(
      original.issues.get(before.id)?.map((i) => issueKey(i, assigned(before))),
    );
    const pair = assigned(after);
    return (dispatch.issues.get(after.id) ?? []).map((issue) => {
      if (issue.otherId) clashes.add(issue.otherId);
      const existing = prior.has(issueKey(issue, pair));
      const name = issue.role ? pair[issue.role] + ' · ' : '';
      return { existing, text: name + issue.text };
    });
  });
  for (const { from, to } of links) {
    if (!replacements.has(from) && !replacements.has(to)) continue;
    const a = lookup(from),
      b = lookup(to);
    if (!a || !b) blockers.push('Linked booking unavailable · ' + from + ' → ' + to);
    else if (a.end > b.start)
      blockers.push(a.code + ' must finish before ' + b.code + ' starts at ' + clock(b.start));
  }
  for (const slot of slots) {
    const other = slot.reason === 'collision' ? lookup(slot.id)?.code : slot.closure.label;
    const moving = lookup(slot.movingId)!;
    blockers.push(
      moving.code +
        ' · ' +
        moving.row +
        ' overlaps ' +
        other +
        ' · ' +
        clock(slot.start) +
        '–' +
        clock(slot.end),
    );
  }
  const impacts = rotations?.compare(schedule, scope) ?? [];
  const breaks = impacts.filter((i) => i.state !== 'Existing');
  for (const { gap } of breaks) {
    clashes.add(gap.previous.id);
    clashes.add(gap.next.id);
  }
  const messages = edits
    .flatMap(({ after }, i) =>
      issues[i].map((issue) => ({
        ...issue,
        text: after.code + ' · ' + issue.text,
      })),
    )
    .sort((a, b) => Number(a.existing) - Number(b.existing));
  const first = messages[0];
  const count = blockers.length + messages.length + breaks.length;
  const missing = breaks[0]?.gap;
  const headline = missing
    ? missing.next.row + ' · Missing flight ' + missing.route
    : first
      ? (first.existing ? 'Existing · ' : 'New · ') + first.text
      : blockers[0];
  const changed =
    !!additions.length ||
    edits.some(
      ({ before, after }) =>
        before.start !== after.start ||
        before.end !== after.end ||
        before.row !== after.row ||
        (after.kind === 'leg' &&
          seats.some((role) => assigned(before)[role] !== assigned(after)[role])),
    );
  const conflict =
    slots[0] ?? (count ? { reason: 'rejected' as const, id: proposal.before.id } : undefined);
  return {
    edits,
    additions,
    dispatch,
    issues,
    blockers,
    rotations,
    impacts,
    count,
    headline,
    changed,
    clashes,
    schedule,
    closures,
    proposal: { ...proposal, conflict },
  };
}
export type Assessment = ReturnType<typeof assess>;
