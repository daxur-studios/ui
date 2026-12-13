import {
  ChangeDetectionStrategy,
  computed,
  Component,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { UiFormControl, provideUiFormControl } from '../forms/ui-form-control';
import { UiGameSurface } from './surface';
import { UiMetalDirective } from './metal.directive';
import { FlightDip } from './flight-dip';

/** Adaptive opens Glide into Wave during interaction. The other shapes stay fixed. */
export type FlightLevelStyle = 'adaptive' | 'fold' | 'glide' | 'wave';

/** A percentage rail with native keyboard, pointer and assistive technology behaviour. */
@Component({
  selector: 'ui-game-level',
  templateUrl: './level.html',
  styleUrl: './level.scss',
  imports: [UiMetalDirective, FlightDip],
  providers: [provideUiFormControl(() => UiGameLevel)],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiGameLevel extends UiFormControl<number> {
  readonly label = input.required<string>();
  readonly flightStyle = input<FlightLevelStyle>('adaptive');
  readonly value = model(0);
  /** Native range drags can drop :active before touchend. Leave value handling to the browser. */
  protected readonly touching = signal(false);
  /** Keep out-of-range signal writes inside the same bounds as native input and form writes. */
  protected readonly level = computed(() => this.coerceWrittenValue(this.value()));
  protected readonly surface = inject(UiGameSurface);
  protected coerceWrittenValue(value: number | null | undefined) {
    return typeof value === 'number' && Number.isFinite(value)
      ? Math.min(100, Math.max(0, Math.round(value)))
      : 0;
  }
  protected edit(event: Event) {
    if (!this.isDisabled())
      this.updateValueFromUser((event.target as HTMLInputElement).valueAsNumber);
  }
}
