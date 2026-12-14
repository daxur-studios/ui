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
export function occupiesAircraft(a: Segment, b: Segment) {
  return a.kind !== 'standby' && b.kind !== 'standby';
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
  const choices: { pair: Pair; changed: number }[] = [];
  for (const captain of team) {
    if (captain.role !== 'Captain') continue;
    for (const officer of team) {
      if (officer.role !== 'First officer') continue;
      const pair = { Captain: captain.id, 'First officer': officer.id };
      const changed = seats.filter((role) => current[role] !== pair[role]).length;
      if (changed && !dispatch.check(leg, pair).length) choices.push({ pair, changed });
    }
  }
  return choices.sort((a, b) => a.changed - b.changed);
}

/** Check the whole replacement snapshot. Unrelated published issues never block this operation. */
export function assess(
  proposal: TimelineProposal<Segment>,
  bars: readonly Segment[],
  links: readonly TimelineLink[],
  original: Dispatch,
  slots: readonly TimelineAvailabilityConflict[] = [],
  closures: readonly TimelineClosure[] = [],
) {
  const edits = [proposal, ...proposal.related];
  const saved = new Map(bars.map((bar) => [bar.id, bar]));
  const replacements = new Map(edits.map((edit) => [edit.after.id, edit.after]));
  const lookup = (id: string) => replacements.get(id) ?? saved.get(id);
  const schedule = bars.map((bar) => replacements.get(bar.id) ?? bar);
  const dispatch = new Dispatch(schedule, replacements);
  const clashes = new Set<string>();
  const blockers: string[] = [];
  const issues = edits.map(({ before, after, action }) => {
    if (saved.get(before.id) !== before)
      blockers.push(before.code + ' · Schedule changed. Review the latest booking.');
    if (!(action === 'move' ? before.movable : before.resizable))
      blockers.push(before.code + ' · Locked');
    if (after.end <= after.start || after.end - after.start > DAY)
      blockers.push(before.code + ' · Choose a duration between 1 minute and 24 hours');
    if (after.kind !== 'leg') return [];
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
  const messages = edits
    .flatMap(({ after }, i) =>
      issues[i].map((issue) => ({
        ...issue,
        text: after.code + ' · ' + issue.text,
      })),
    )
    .sort((a, b) => Number(a.existing) - Number(b.existing));
  const first = messages[0];
  const count = blockers.length + messages.length;
  const headline = first ? (first.existing ? 'Existing · ' : 'New · ') + first.text : blockers[0];
  const changed = edits.some(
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
    dispatch,
    issues,
    blockers,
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
