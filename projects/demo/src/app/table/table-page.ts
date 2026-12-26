import { Component, signal, ChangeDetectionStrategy } from '@angular/core';
import { UiTable, UiCell, type UiColumn, type UiRowMove } from '@daxur-studios/ui';

const TEAMS = ['Kestrel', 'Pioneer', 'Meridian', 'Altair'];
const ENTRIES = 100;
const SCORE_STEP = 137;
const SCORE_LIMIT = 1000;
interface Team {
  id: number;
  name: string;
  points: number;
  division: string;
}

/** A local leaderboard lets designers exercise the same table across all harness themes. */
@Component({
  imports: [UiTable, UiCell],
  templateUrl: './table-page.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './table-page.scss',
})
export class TablePage {
  protected readonly rows = signal(
    Array.from({ length: ENTRIES }, (_, id) => ({
      id,
      name: TEAMS[id % TEAMS.length] + ' ' + (id + 1),
      points: (id * SCORE_STEP) % SCORE_LIMIT,
      division: id % 2 ? 'East' : 'West',
    })),
  );
  protected readonly key = (r: Team) => r.id;
  protected readonly movable = () => true;
  protected readonly columns: UiColumn<Team>[] = [
    { key: 'name', title: 'Squad', value: (r) => r.name },
    { key: 'division', title: 'Division', value: (r) => r.division },
    { key: 'points', title: 'Points', value: (r) => r.points },
  ];
  protected move({ previousIndex, currentIndex }: UiRowMove<Team>) {
    const next = [...this.rows()];
    next.splice(currentIndex, 0, ...next.splice(previousIndex, 1));
    this.rows.set(next);
  }
}
