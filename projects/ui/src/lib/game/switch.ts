import { ChangeDetectionStrategy, Component, inject, input, model } from '@angular/core';
import { UiFormControl, provideUiFormControl } from '../forms/ui-form-control';
import { UiGameSurface } from './surface';
import { UiMetalDirective } from './metal.directive';

/** A labelled switch whose state remains readable without colour. */
@Component({
  selector: 'ui-game-switch',
  templateUrl: './switch.html',
  styleUrl: './switch.scss',
  imports: [UiMetalDirective],
  providers: [provideUiFormControl(() => UiGameSwitch)],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiGameSwitch extends UiFormControl<boolean> {
  readonly label = input.required<string>();
  readonly value = model(false);
  protected readonly surface = inject(UiGameSurface);
  protected coerceWrittenValue(value: boolean | null | undefined) {
    return value === true;
  }
  protected toggle() {
    if (!this.isDisabled()) this.updateValueFromUser(!this.value());
  }
}
