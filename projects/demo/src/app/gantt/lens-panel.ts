import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { LENSES, STYLES, type Lens, type Style } from './operations';

/** Change how the same bookings are inspected without rewriting the schedule. */
@Component({
  selector: 'demo-lens-panel',
  templateUrl: './lens-panel.html',
  styleUrl: './lens-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LensPanel {
  protected readonly lenses = LENSES;
  protected readonly styles = STYLES;
  readonly locations = model(false);
  readonly continuity = model(false);
  readonly handling = model(false);
  readonly grid = input(false);
  readonly switchGrid = output<boolean>();
  readonly summary = input(false);
  readonly selectedOnly = input(false);
  readonly lens = input.required<Lens>();
  readonly assignments = output<void>();
  readonly choose = output<Lens>();
  readonly shape = model.required<Style>();
  readonly attention = model.required<boolean>();
  readonly revised = model.required<boolean>();
}
