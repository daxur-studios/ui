import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
  signal,
  viewChild,
  ElementRef,
  afterNextRender,
  inject,
  Injector,
} from '@angular/core';
import { validRange } from './planning-range';
import type { TimelineInterval } from '@daxur-studios/ui';
import { LENSES, STYLES, type Style, type Lens } from './operations';

/** Explicitly exclude transient selections, bookings and incoming reports. */
export interface ViewState {
  range?: TimelineInterval;
  search: string;
  order: string;
  rows: string[];
  collapsed: string[];
  start: number;
  period: 'hours' | 'day' | 'week' | 'month';
  zoom: number;
  lens: Lens;
  shape: Style;
  attention: boolean;
}
type Preset = ViewState & { name: string };
/** Stay inside the calendar's representable range even with corrupted storage. */
const MAX_START = 100_000_000_000;
/** Restrict stored data to simple identifiers before using it to order live objects. */
function strings(value: unknown) {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}
function valid(p: Preset, max: number, video: boolean) {
  return (
    p &&
    typeof p.name === 'string' &&
    !!p.name.trim() &&
    (p.range === undefined || (!!p.range && validRange(p.range))) &&
    typeof p.search === 'string' &&
    ['default', 'manual', 'grouped', 'selected', 'reverse', 'detail'].includes(p.order) &&
    strings(p.rows) &&
    strings(p.collapsed) &&
    Number.isFinite(p.start) &&
    Math.abs(p.start) < MAX_START &&
    Number.isInteger(p.zoom) &&
    p.zoom >= 0 &&
    p.zoom <= max &&
    ['hours', 'day', 'week', 'month'].includes(p.period) &&
    (!video || (p.period === 'hours' && p.lens === 'Schedule')) &&
    LENSES.includes(p.lens) &&
    STYLES.includes(p.shape) &&
    typeof p.attention === 'boolean'
  );
}

/** Local presets are opt-in and scoped to each example, independent of edit history. */
@Component({
  selector: 'demo-saved-views',
  templateUrl: './saved-views.html',
  styleUrl: './saved-views.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SavedViews {
  readonly video = input.required<boolean>();
  readonly state = input.required<ViewState>();
  readonly maxZoom = input.required<number>();
  readonly restore = output<ViewState>();
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('views');
  private readonly injector = inject(Injector);
  protected readonly opened = signal(false);
  protected readonly entries = signal<Preset[]>([]);
  protected readonly name = signal('');
  protected readonly editing = signal<Preset | null>(null);
  protected readonly deleting = signal<Preset | null>(null);
  protected readonly message = signal('');
  private key() {
    return 'airside.views.v1.' + (this.video() ? 'video' : 'flights');
  }
  protected open() {
    this.edit();
    this.entries.set([]);
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(this.key()) ?? '[]');
      if (Array.isArray(raw))
        this.entries.set(raw.filter((p) => valid(p, this.maxZoom(), this.video())));
    } catch {
      this.message.set('Could not read saved views on this device.');
    }
    this.opened.set(true);
    afterNextRender(() => this.dialog()?.nativeElement.showModal(), { injector: this.injector });
  }
  protected edit(view: Preset | null = null) {
    this.editing.set(view);
    this.name.set(view?.name ?? '');
    this.deleting.set(null);
    this.message.set('');
  }
  private write(list: Preset[]) {
    try {
      localStorage.setItem(this.key(), JSON.stringify(list));
      this.entries.set(list);
      this.edit();
    } catch {
      this.message.set('Unable to save changes. Check browser storage.');
    }
  }
  protected save() {
    const name = this.name().trim(),
      current = this.editing();
    if (!name) return;
    if (this.entries().some((p) => p !== current && p.name.toLowerCase() === name.toLowerCase())) {
      this.message.set('Choose a different name.');
      return;
    }
    this.write(
      current
        ? this.entries().map((p) => (p === current ? { ...p, name } : p))
        : [...this.entries(), { ...this.state(), name }],
    );
  }
  protected remove(view: Preset) {
    if (this.deleting() !== view) {
      this.edit();
      this.deleting.set(view);
      return;
    }
    this.write(this.entries().filter((p) => p !== view));
  }
}
