import {
  afterNextRender,
  Injector,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TimelineFinder, type TimelineHit, type TimelineLookup } from '@daxur-studios/ui';
import { calendarDate, clock, DAY, onDate } from './time';

/** Find on the full dataset without replacing the local row filter or the selection. */
@Component({
  selector: 'demo-timeline-find',
  templateUrl: './timeline-find.html',
  styleUrl: './timeline-find.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:keydown)': 'shortcut($event)' },
})
export class TimelineFind {
  readonly lookup = input.required<TimelineLookup>();
  readonly start = input.required<number>();
  readonly video = input(false);
  readonly hint = input.required<string>();
  /** Keep Find open until the matching occurrence has loaded. */
  readonly canFocus = input(true);
  readonly focusResult = output<TimelineHit>();
  readonly jump = output<TimelineHit>();
  readonly dismiss = output<void>();
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  private readonly launcher = viewChild.required<ElementRef<HTMLButtonElement>>('launcher');
  protected readonly finder = new TimelineFinder((q, s) => this.lookup()(q, s));
  protected readonly visible = signal(false);
  protected readonly text = signal('');
  protected readonly anchor = signal(0);
  protected readonly calendarDate = calendarDate;
  protected readonly time = clock;
  private readonly injector = inject(Injector);
  private previous: HTMLElement | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.finder.reset());
  }
  protected shortcut(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || document.querySelector('dialog[open]'))
      return;
    if (event.key === 'Escape' && this.visible()) {
      event.preventDefault();
      this.close();
      return;
    }
    if (
      event.key.toLowerCase() !== 'f' ||
      !(event.ctrlKey || event.metaKey) ||
      event.altKey ||
      event.shiftKey
    )
      return;
    event.preventDefault();
    this.open();
  }
  protected open() {
    if (!this.visible()) {
      this.previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      this.anchor.set(Math.floor(this.start() / DAY) * DAY);
      this.visible.set(true);
    }
    afterNextRender(
      () => {
        if (!this.visible()) return;
        const input = this.field().nativeElement;
        input.focus();
        input.select();
      },
      { injector: this.injector },
    );
  }
  focusLauncher() {
    this.launcher().nativeElement.focus();
  }
  close() {
    if (!this.visible()) return;
    this.dismiss.emit();
    this.finder.reset();
    this.visible.set(false);
    const previous = this.previous;
    (previous?.isConnected && previous !== document.body
      ? previous
      : this.launcher().nativeElement
    ).focus({ preventScroll: true });
  }
  protected transfer(event: Event) {
    event.preventDefault();
    if (!this.canFocus()) return;
    const hit = this.finder.hit();
    if (!hit || this.finder.status() !== 'found') return;
    this.finder.reset();
    this.visible.set(false);
    this.focusResult.emit(hit);
  }
  protected clearResult() {
    this.finder.reset();
    this.dismiss.emit();
  }
  protected date(value: string) {
    this.anchor.set(onDate(this.anchor(), value));
    this.clearResult();
  }
  protected async seek(direction: 1 | -1) {
    const hit = await this.finder.find(this.text(), this.anchor(), direction);
    if (hit) this.jump.emit(hit);
  }
}
