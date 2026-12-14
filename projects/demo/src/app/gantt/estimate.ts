import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import type { Style } from './operations';

/** Use a constant-height drawing space so overlapping estimates can share the gutter. */
@Component({
  selector: 'demo-estimate',
  templateUrl: './estimate.html',
  styleUrl: './estimate.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Estimate {
  readonly width = input.required<number>();
  readonly left = input.required<boolean>();
  readonly right = input.required<boolean>();
  readonly delta = input.required<number>();
  readonly shape = input.required<Style>();
  protected readonly path = computed(() => {
    const w = this.width();
    if (this.shape() === 'Bracket')
      return (
        (this.left() ? 'M1 1V7' : 'M0 7') +
        ' H' +
        (this.right() ? w - 1 : w) +
        (this.right() ? 'V1' : '')
      );
    const early = this.delta() < 0;
    const tip = early ? 0 : w;
    const cap = early ? this.left() : this.right();
    const tail = early ? this.right() : this.left();
    const base = early ? w : 0;
    return (
      'M' +
      base +
      ' 5H' +
      tip +
      (cap ? 'm' + (early ? 5 : -5) + ' -4L' + tip + ' 5l' + (early ? 5 : -5) + ' 4' : '') +
      (tail ? 'M' + base + ' 1V9' : '')
    );
  });
}
