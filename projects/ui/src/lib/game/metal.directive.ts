import { Directive, ElementRef, afterRenderEffect, inject, input } from '@angular/core';
import { paintMetal, type MetalPart } from './metal';

/** Resizes decorative metal independently of the accessible controls underneath it. */
@Directive({ selector: 'canvas[uiMetal]', host: { 'aria-hidden': 'true' } })
export class UiMetalDirective {
  readonly uiMetal = input.required<MetalPart>();
  readonly seed = input(1);
  private readonly canvas = inject(ElementRef<HTMLCanvasElement>).nativeElement;

  constructor() {
    afterRenderEffect((cleanup) => {
      const part = this.uiMetal(),
        seed = this.seed();
      const observer = new ResizeObserver(() => paintMetal(this.canvas, part, seed));
      observer.observe(this.canvas);
      cleanup(() => observer.disconnect());
    });
  }
}
