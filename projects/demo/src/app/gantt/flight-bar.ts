import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Segment } from './data';
import { operations, status, TASKS, type Style, type Lens } from './operations';

/** Keep the schedule's hit region intact while swapping the painted SVG silhouette. */
@Component({
  selector: 'demo-flight-bar',
  templateUrl: './flight-bar.html',
  styleUrl: './flight-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FlightBar {
  protected readonly tasks = TASKS;
  readonly bar = input.required<Segment>();
  readonly width = input.required<number>();
  readonly lens = input.required<Lens>();
  readonly shape = input.required<Style>();
  readonly revised = input.required<boolean>();
  readonly time = input.required<(value: number) => string>();
  protected readonly info = computed(() => operations(this.bar(), this.revised()));
  protected readonly state = computed(() => status(this.lens(), this.info()));
  protected readonly bracket = computed(
    () => this.lens() === 'Tracking' && this.shape() === 'Bracket',
  );
  protected readonly arrow = computed(() => this.lens() === 'Tracking' && this.shape() === 'Delta');
  /** Preserve tip and corner radii when a booking is a few pixels wide. */
  protected readonly path = computed(() => {
    const w = this.width() - 1,
      tip = Math.min(10, w / 4);
    if (this.bracket()) return 'M.8 15 V6 Q.8 1 6 1 H' + (w - 6) + ' Q' + w + ' 1 ' + w + ' 6 V15';
    if (this.arrow())
      return (
        'M1 1 H' + (w - tip) + ' L' + w + ' 26 ' + (w - tip) + ' 51 H1 L' + (1 + tip / 2) + ' 26 Z'
      );
    return (
      'M1 6 Q1 1 6 1 H' +
      (w - tip) +
      ' L' +
      w +
      ' 11 V46 Q' +
      w +
      ' 51 ' +
      (w - 5) +
      ' 51 H' +
      (1 + tip) +
      ' L1 41 Z'
    );
  });
}
