import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  model,
  output,
  viewChild,
  viewChildren,
} from '@angular/core';
import type { Gap } from './rotations';
import type { Segment } from './data';
import { assigned } from './dispatch';
import { status, type Lens, type Operations } from './operations';
import { dateLabel, clock } from './time';

/** Limit DOM work even when comparing a month of departures. */
const PAGE_SIZE = 50;
/** Keep URL values, comparison keys and column labels in sync. */
export const GRID_COLUMNS = ['code', 'start', 'end', 'row', 'captain', 'officer', 'state'] as const;
type Column = (typeof GRID_COLUMNS)[number];
export type GridOrder = { column: Column; descending: boolean };

/** Compare the same occurrences shown by the fleet chart, without copying editable state. */
@Component({
  selector: 'demo-flight-grid',
  templateUrl: './flight-grid.html',
  styleUrl: './flight-grid.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FlightGrid {
  readonly bookings = input.required<readonly Segment[]>();
  readonly gaps = input<ReadonlyMap<string, Gap>>();
  readonly selected = input.required<ReadonlySet<string>>();
  readonly current = input.required<string | null>();
  readonly lens = input.required<Lens>();
  readonly info = input.required<(bar: Segment) => Operations>();
  readonly range = input.required<string>();
  readonly order = model.required<GridOrder>();
  readonly pick = output<readonly string[]>();
  readonly inspect = output<Segment>();
  readonly locate = output<Segment>();
  readonly move = output<string>();
  protected readonly columns = GRID_COLUMNS;
  protected readonly labels = {
    code: 'Booking',
    start: 'Start',
    end: 'End',
    row: 'Aircraft',
    captain: 'Captain',
    officer: 'First officer',
    state: 'Status',
  };
  protected readonly date = dateLabel;
  protected readonly time = clock;
  private readonly injector = inject(Injector);
  private readonly entries = viewChildren<ElementRef<HTMLButtonElement>>('entry');
  private readonly viewport = viewChild.required<ElementRef<HTMLDivElement>>('viewport');
  private anchor?: string;
  protected readonly sorted = computed(() => {
    const lens = this.lens();
    const { column, descending } = this.order();
    const rows = this.bookings().map((bar) => {
      const leg = bar.kind === 'leg';
      const pair = leg ? assigned(bar) : null;
      const type = leg
        ? bar.positioning
          ? 'Positioning'
          : 'Customer'
        : bar.kind === 'service'
          ? 'Service'
          : 'Standby';
      const detail = leg && lens !== 'Schedule' ? status(lens, this.info()(bar)) : null;
      const gap = lens === 'Schedule' && this.gaps()?.get(bar.id);
      return {
        bar,
        code: bar.code,
        start: bar.start,
        end: bar.end,
        row: bar.row,
        captain: pair?.Captain ?? '—',
        officer: pair?.['First officer'] ?? '—',
        state: gap ? 'Aircraft gap · ' + gap.route : (detail?.text ?? type),
        tone: gap ? 'alert' : detail?.tone,
        type,
      };
    });
    return rows.sort((a, b) => {
      const x = a[column],
        y = b[column];
      const difference =
        typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return (
        (descending ? -difference : difference) ||
        a.start - b.start ||
        a.bar.id.localeCompare(b.bar.id)
      );
    });
  });
  /** A selection can repin time pages without changing the visible ordering. Keep the page in that case. */
  protected readonly page = linkedSignal<string[], number>({
    source: () => this.sorted().map((r) => r.bar.id),
    computation: (ids, previous) =>
      previous &&
      previous.source.length === ids.length &&
      ids.every((id, i) => previous.source[i] === id)
        ? previous.value
        : 0,
  });
  protected readonly first = computed(() => this.page() * PAGE_SIZE);
  protected readonly visible = computed(() =>
    this.sorted().slice(this.first(), this.first() + PAGE_SIZE),
  );
  protected readonly last = computed(() => this.first() + this.visible().length);
  protected sort(column: Column) {
    this.anchor = undefined;
    this.order.set({
      column,
      descending: this.order().column === column && !this.order().descending,
    });
    this.page.set(0);
    this.viewport().nativeElement.scrollTop = 0;
  }
  protected turn(delta: number) {
    this.page.update((page) => page + delta);
    this.viewport().nativeElement.scrollTop = 0;
  }
  /** Shift adds the inclusive range in the current sort order, including intervening pages. */
  protected toggle(id: string, event: MouseEvent) {
    const selected = new Set(this.selected());
    const rows = this.sorted();
    const from = rows.findIndex((r) => r.bar.id === this.anchor);
    if (event.shiftKey && from >= 0) {
      const to = rows.findIndex((r) => r.bar.id === id);
      for (const r of rows.slice(Math.min(from, to), Math.max(from, to) + 1))
        selected.add(r.bar.id);
      // A native click unchecks a previously picked endpoint even if membership did not change.
      (event.currentTarget as HTMLInputElement).checked = true;
    } else {
      if (!selected.delete(id)) selected.add(id);
      this.anchor = id;
    }
    this.pick.emit([...selected]);
  }
  /** Reveal the stable occurrence after a find, re-sort or confirmed edit. Keep Find's input active. */
  reveal(id: string, focus = false) {
    const index = this.sorted().findIndex((r) => r.bar.id === id);
    if (index < 0) return false;
    this.page.set(Math.floor(index / PAGE_SIZE));
    afterNextRender(
      () => {
        const button = this.entries().find(
          (e) => e.nativeElement.dataset['booking'] === id,
        )?.nativeElement;
        if (!button) return;
        if (focus) button.focus({ preventScroll: true });
        button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      },
      { injector: this.injector },
    );
    return true;
  }
}
