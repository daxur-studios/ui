import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { UiGameSurface } from './surface';
import { UiMetalDirective } from './metal.directive';

/** Native action button with chrome outside the label and full submit semantics. */
@Component({
  selector: 'button[uiGameAction]',
  templateUrl: './action.html',
  styleUrl: './action.scss',
  imports: [UiMetalDirective],
  host: {
    '[class.sigil]': "surface.skin()==='sigil'",
    '[class.secondary]': "uiGameAction()==='secondary'",
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiGameAction {
  readonly uiGameAction = input<'' | 'secondary'>('');
  protected readonly surface = inject(UiGameSurface);
}
