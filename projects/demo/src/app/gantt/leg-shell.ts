import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { Segment } from './data';

/** Draw the grips supplied by the chart. Locked or cropped edges stay plain. */
@Component({
  selector: 'demo-leg-shell',
  templateUrl: './leg-shell.html',
  styleUrl: './leg-shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.positioning]': 'bar().positioning',
    '[class.left]': 'trimStart()',
    '[class.right]': 'trimEnd()',
  },
})
export class LegShell {
  readonly bar = input.required<Segment>();
  readonly attention = input<string>();
  readonly width = input.required<number>();
  readonly trimStart = input.required<boolean>();
  readonly trimEnd = input.required<boolean>();
  readonly time = input.required<(value: number) => string>();
}
