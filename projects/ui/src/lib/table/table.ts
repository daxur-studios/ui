import {
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChildren,
  DestroyRef,
  Directive,
  ElementRef,
  inject,
  input,
  output,
  signal,
  TemplateRef,
  viewChild,
  afterNextRender,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { DragDropModule, moveItemInArray, type CdkDragDrop } from '@angular/cdk/drag-drop';
import { nextSort, projectRows, type UiColumn, type UiRowMove, type UiSort } from './table-model';

/** Default preferred width of a data column in CSS pixels. */
const DEFAULT_WIDTH = 180;
/** Keep the resize handle and heading accessible. */
const MIN_WIDTH = 64;
/** Keyboard resize increment in CSS pixels. */
const RESIZE_STEP = 16;
/** Fixed space for the optional row grip. */
const GRIP_WIDTH = 36;

/** Named projected cell, with the row implicit and the column available as column. */
@Directive({ selector: 'ng-template[uiCell]' })
export class UiCell {
  readonly key = input.required<string>({ alias: 'uiCell' });
  readonly template = inject(TemplateRef);
}

type Pin = 'left' | 'right' | '';
interface Layout {
  width?: number;
  hidden?: boolean;
  pin?: Pin;
}

/** Scroll the supplied rows in a themed viewport. Emit moves only from an unchanged source view. */
@Component({
  selector: 'ui--table',
  imports: [NgTemplateOutlet, DragDropModule],
  templateUrl: './table.html',
  styleUrl: './table.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiTable<T> {
  readonly rows = input.required<readonly T[]>();
  readonly columns = input.required<readonly UiColumn<T>[]>();
  readonly rowKey = input.required<(row: T) => string | number>();
  readonly label = input.required<string>();
  readonly searchable = input(true);
  readonly configurable = input(true);
  readonly filterable = input(true);
  readonly movable = input<((row: T) => boolean) | null>(null);
  readonly empty = input('No rows');
  readonly rowTemplate = input<TemplateRef<{
    $implicit: T;
    columns: readonly UiColumn<T>[];
  }> | null>(null);
  readonly headerTemplate = input<TemplateRef<{ $implicit: UiColumn<T> }> | null>(null);
  readonly rowMove = output<UiRowMove<T>>();
  readonly viewportScroll = output<void>();
  private readonly viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
  private readonly cells = contentChildren(UiCell);
  protected readonly templates = computed(
    () => new Map(this.cells().map((c) => [c.key(), c.template])),
  );
  private readonly layout = signal(new Map<string, Layout>());
  private readonly keys = signal<string[]>([]);
  private readonly available = signal(0);
  private readonly frozen = signal<readonly T[] | null>(null);
  protected readonly panel = signal(false);
  protected readonly filtersOpen = signal(false);
  protected readonly query = signal('');
  protected readonly filters = signal(new Map<string, string>());
  protected readonly sorting = signal<UiSort[]>([]);
  protected readonly grip = GRIP_WIDTH;

  protected readonly configured = computed(() => {
    const keys = this.keys();
    const index = (key: string) => (keys.includes(key) ? keys.indexOf(key) : keys.length);
    const configured = this.columns()
      .map((c) => {
        const config = this.layout().get(c.key);
        return {
          ...c,
          width: Math.max(MIN_WIDTH, config?.width ?? c.width ?? DEFAULT_WIDTH),
          hidden: !!config?.hidden,
          pin: config?.pin ?? c.pin ?? ('' as Pin),
        };
      })
      .sort((a, b) => index(a.key) - index(b.key));
    // Input columns can disappear, for example when entering a read-only view.
    if (configured[0] && configured.every((c) => c.hidden)) configured[0].hidden = false;
    return configured;
  });
  protected readonly visible = computed(() => {
    const fields = this.configured().filter((c) => !c.hidden);
    // Pin at most the space that still leaves a readable scrolling column.
    const grip = this.movable() ? GRIP_WIDTH : 0;
    const total = fields.reduce((n, c) => n + c.width, grip);
    const pins = fields.reduce((n, c) => (c.pin ? n + c.width : n), 0);
    const sticky = pins + MIN_WIDTH < this.available();
    const flexible = fields.filter((c) => !c.pin && !this.layout().get(c.key)?.width);
    const extra = Math.max(0, this.available() - total) / (flexible.length || fields.length || 1);
    const ordered = [
      ...fields.filter((c) => c.pin === 'left'),
      ...fields.filter((c) => !c.pin),
      ...fields.filter((c) => c.pin === 'right'),
    ];
    let left = 0,
      right = 0;
    const result = ordered.map((c) => {
      const width = c.width + (!flexible.length || flexible.includes(c) ? extra : 0);
      const offset = sticky && c.pin === 'left' ? left : null;
      if (c.pin === 'left') left += width;
      return { ...c, width, left: offset, right: null as number | null };
    });
    for (const c of [...result].reverse()) {
      if (sticky && c.pin === 'right') {
        c.right = right;
        right += c.width;
      }
    }
    return result;
  });
  protected readonly totalWidth = computed(() =>
    this.visible().reduce((sum, c) => sum + c.width, this.movable() ? GRIP_WIDTH : 0),
  );
  protected readonly filtered = computed(
    () => !!this.query().trim() || [...this.filters().values()].some((v) => v.trim()),
  );
  /** Consumers can disable additional move controls whenever the visual order is ambiguous. */
  readonly transformed = computed(() => this.filtered() || this.sorting().length > 0);
  protected readonly display = computed(
    () =>
      this.frozen() ??
      projectRows(this.rows(), this.columns(), this.query(), this.filters(), this.sorting()),
  );

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const viewport = this.viewport().nativeElement;
      const observer = new ResizeObserver(() => this.available.set(viewport.clientWidth));
      observer.observe(viewport);
      destroy.onDestroy(() => observer.disconnect());
    });
  }

  protected configure(key: string, patch: Layout) {
    this.layout.update((map) => new Map(map).set(key, { ...map.get(key), ...patch }));
  }

  protected pin(key: string, value: string) {
    if (value === '' || value === 'left' || value === 'right') this.configure(key, { pin: value });
  }

  protected sort(key: string, event: MouseEvent) {
    this.sorting.update((order) => nextSort(order, key, event.shiftKey));
  }

  protected sortIndex(key: string) {
    return this.sorting().findIndex((s) => s.key === key);
  }
  protected filter(key: string, value: string) {
    this.filters.update((map) => new Map(map).set(key, value));
  }

  /** Restore source order and all rows without discarding column preferences. */
  clearView() {
    this.sorting.set([]);
    this.filters.set(new Map());
    this.query.set('');
  }

  protected resetColumns() {
    this.keys.set([]);
    this.layout.set(new Map());
  }

  protected moveColumn(from: number, to: number) {
    const visible = this.visible();
    if (!visible[from] || !visible[to] || from === to) return;
    const keys = visible.map((c) => c.key);
    moveItemInArray(keys, from, to);
    this.configure(visible[from].key, { pin: visible[to].pin });
    this.keys.set(keys);
  }

  protected startResize(event: PointerEvent, key: string, width: number) {
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    const start = event.clientX;
    handle.onpointermove = (e) =>
      this.configure(key, { width: Math.max(MIN_WIDTH, width + e.clientX - start) });
    handle.onlostpointercapture = () => {
      handle.onpointermove = null;
    };
  }

  protected sizeKey(event: KeyboardEvent, key: string, width: number) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      this.configure(key, {
        width: Math.max(
          MIN_WIDTH,
          width + (event.key === 'ArrowLeft' ? -RESIZE_STEP : RESIZE_STEP),
        ),
      });
    }
  }

  protected fit(index: number) {
    const table = this.viewport().nativeElement.querySelector('table')!;
    const cellIndex = index + (this.movable() ? 1 : 0);
    table.classList.add('measure');
    try {
      const width = table.rows[0].cells[cellIndex].offsetWidth;
      this.configure(this.visible()[index].key, { width: Math.max(MIN_WIDTH, width) });
    } finally {
      table.classList.remove('measure');
    }
  }

  protected moveByKey(event: KeyboardEvent, index: number) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const target = index + (event.key === 'ArrowUp' ? -1 : 1);
    const rows = this.rows(),
      canMove = this.movable();
    if (this.transformed() || !canMove || target < 0 || target >= rows.length) return;
    if (canMove(rows[index]) && canMove(rows[target])) {
      this.rowMove.emit({ row: rows[index], previousIndex: index, currentIndex: target });
    }
  }

  protected begin() {
    this.frozen.set(this.display());
  }
  protected finish() {
    this.frozen.set(null);
  }

  protected drop(event: CdkDragDrop<unknown>) {
    const { previousIndex, currentIndex, isPointerOverContainer } = event;
    const snapshot = this.frozen();
    const rows = this.rows(),
      canMove = this.movable(),
      key = this.rowKey();
    this.finish();
    if (
      !snapshot ||
      !canMove ||
      this.transformed() ||
      !isPointerOverContainer ||
      previousIndex === currentIndex
    )
      return;
    if (snapshot.length !== rows.length || snapshot.some((r, i) => key(r) !== key(rows[i]))) return;
    if (canMove(rows[previousIndex]))
      this.rowMove.emit({ row: rows[previousIndex], previousIndex, currentIndex });
  }
}
