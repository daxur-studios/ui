import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TURN, type Gap, type Impact } from './rotations';
import { clock, dateLabel } from './time';
import { interval } from './proposal';

/** Show the gap between two published or proposed flights without creating a booking. */
@Component({
  selector: 'demo-ferry-preview',
  templateUrl: './ferry-preview.html',
  styleUrl: './ferry-preview.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FerryPreview {
  readonly gap = input.required<Gap>();
  readonly state = input<Impact['state']>();
  protected readonly turn = TURN;
  protected readonly clock = clock;
  protected readonly date = dateLabel;
  protected readonly interval = interval;
  protected readonly spans = computed(() => {
    const { previous, next, slot, unavailable } = this.gap();
    const duration = next.start - previous.end;
    if (duration <= 0) return [];
    const position = (time: number) =>
      (100 * (Math.min(next.start, Math.max(previous.end, time)) - previous.end)) / duration;
    return [...unavailable, ...(slot ? [slot] : [])].map((b) => ({
      left: position(b.start),
      width: position(b.end) - position(b.start),
      ferry: b === slot,
    }));
  });
}
