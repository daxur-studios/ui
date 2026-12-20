import { Component, computed, input } from '@angular/core';
import {
  PortalRegistryService,
  PortalWidgetSlotDirective,
  PortalOutletComponent,
} from '@daxur-studios/portal-layout';

/** Optional container. Local template registrations keep embedded apps independent. */
@Component({
  selector: 'ui-navigation-shell',
  imports: [PortalWidgetSlotDirective, PortalOutletComponent],
  providers: [PortalRegistryService],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class UiNavigationShell {
  /** Unique across the document because flow widgets can cross Angular injector boundaries. */
  readonly scope = input.required<string>();
  readonly top = computed(() => this.scope() + '.top');
  readonly bottom = computed(() => this.scope() + '.bottom');
}
