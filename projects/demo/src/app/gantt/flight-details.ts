import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import type { Handoff } from './handoffs';
import type { Pair } from './dispatch';
import { TASKS, status, type Lens, type Operations } from './operations';

/** Expose every status in text even when only a marker fits. */
@Component({
  selector: 'demo-flight-details',
  templateUrl: './flight-details.html',
  styleUrl: './flight-details.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FlightDetails {
  readonly handoffs = input<Handoff[]>();
  readonly pair = input.required<Pair>();
  readonly info = input.required<Operations>();
  readonly time = input.required<(n: number) => string>();
  readonly lens = input.required<Lens>();
  protected readonly tracking = computed(() => status('Tracking', this.info()));
  protected readonly tasks = TASKS;
}
