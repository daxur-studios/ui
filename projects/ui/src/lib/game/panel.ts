import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { UiGameSurface } from './surface';
import { UiMetalDirective } from './metal.directive';

/** Frame projected content without stretching the relief or intercepting input. */
@Component({
  selector: 'ui-game-panel',
  templateUrl: './panel.html',
  styleUrl: './panel.scss',
  imports: [UiMetalDirective],
  host: { '[class.sigil]': "surface.skin()==='sigil'" },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiGamePanel {
  protected readonly surface = inject(UiGameSurface);
  /** Keep corner identities stable when changing the ornament seed. */
  protected readonly corners = ['nw', 'ne', 'sw', 'se'];
}
