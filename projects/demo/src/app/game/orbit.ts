import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  viewChild,
} from '@angular/core';
import { planet } from './sky';

/** Create the planet texture only while the Flight preview is mounted. */
@Component({
  selector: 'demo-orbit',
  templateUrl: './orbit.html',
  styleUrl: './orbit.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'orbit', 'aria-hidden': 'true' },
})
export class Orbit {
  private readonly globe = viewChild.required<ElementRef<HTMLCanvasElement>>('globe');
  constructor() {
    afterRenderEffect(() => planet(this.globe().nativeElement));
  }
}
