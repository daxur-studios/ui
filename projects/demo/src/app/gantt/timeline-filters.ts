import { Component, ChangeDetectionStrategy, input, output, model } from '@angular/core';
import { calendarDate, onDate } from './time';
import type { ViewState } from './saved-views';

/** Keep search navigation separate from the selection and expose both in a compact toolbar. */
@Component({
  selector: 'demo-timeline-filters',
  templateUrl: './timeline-filters.html',
  styleUrl: './timeline-filters.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimelineFilters {
  readonly video = input.required<boolean>();
  readonly grid = input(false);
  readonly pinned = input(false);
  readonly compact = input<boolean>();
  readonly onlySelected = input.required<boolean>();
  readonly overview = input.required<boolean>();
  readonly search = input.required<string>();
  readonly order = input.required<string>();
  readonly period = input.required<ViewState['period']>();
  readonly start = model.required<number>();
  readonly count = input.required<number>();
  readonly matches = input.required<number>();
  readonly filter = output<string>();
  readonly sort = output<string>();
  readonly setPeriod = output<ViewState['period']>();
  readonly find = output<number>();
  readonly visit = output<number>();
  readonly toggleOnly = output();
  readonly addMatches = output();
  protected readonly calendarDate = calendarDate;
  protected readonly onDate = onDate;
}
