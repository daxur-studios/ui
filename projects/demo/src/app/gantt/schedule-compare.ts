import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { assigned } from './dispatch';
import { totals } from './schedule-options';
import type { Segment } from './data';
import { interval, type Assessment } from './proposal';
import { HOUR, clock, dateLabel } from './time';

/** Show both branches against the same UTC scale so a shorter connection never looks longer. */
@Component({
  selector: 'demo-schedule-compare',
  templateUrl: './schedule-compare.html',
  styleUrl: './schedule-compare.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScheduleCompare {
  readonly plans = input.required<readonly Assessment[]>();
  readonly active = input.required<string>();
  readonly stale = input.required<boolean>();
  readonly locked = input.required<boolean>();
  readonly switchPlan = output<void>();
  protected readonly interval = interval;
  protected readonly assigned = assigned;
  protected readonly comparison = computed(() => {
    const plans = this.plans();
    // Keep the original selection aligned across columns when one alternative adds a ferry.
    const items = plans.map((p) => [...p.edits.map((e) => e.after), ...p.additions]);
    const all = [...items.flat(), ...plans.flatMap((p) => p.edits.map((e) => e.before))];
    const start = Math.floor(Math.min(...all.map((x) => x.start)) / HOUR) * HOUR;
    const end = Math.max(start + HOUR, Math.ceil(Math.max(...all.map((x) => x.end)) / HOUR) * HOUR);
    const point = (value: number) => (100 * (value - start)) / (end - start);
    const columns = plans.map((plan, index) => {
      const { changes, swaps, minutes } = totals(plan);
      const gaps = plan.impacts;
      const saved = new Map(
        plan.edits.map(({ before }) => [
          before.id,
          { left: point(before.start), width: point(before.end) - point(before.start) },
        ]),
      );
      const rows = items[index].map((bar: Segment) => ({
        bar,
        left: point(bar.start),
        width: Math.max(0, point(bar.end) - point(bar.start)),
        added: plan.additions.includes(bar),
        old: saved.get(bar.id),
      }));
      return { name: index ? 'B' : 'A', plan, changes, swaps, minutes, gaps, rows };
    });
    return {
      columns,
      scale: dateLabel(start) + ' ' + clock(start) + ' – ' + dateLabel(end) + ' ' + clock(end),
    };
  });
}
