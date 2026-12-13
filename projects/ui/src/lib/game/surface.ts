import { Component, ChangeDetectionStrategy, input } from '@angular/core';

/** Scopes one game skin independently of the document theme and adjacent previews. */
@Component({
  selector: 'ui-game-surface',
  templateUrl: './surface.html',
  styleUrl: './surface.scss',
  host: { '[attr.data-skin]': 'skin()', '[attr.data-mode]': 'mode()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiGameSurface {
  readonly skin = input<'sigil' | 'flight'>('flight');
  readonly mode = input<'light' | 'dark'>('dark');
  readonly seed = input(1);
}
