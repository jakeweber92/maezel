import { Component, computed, input, InputSignal, Signal } from '@angular/core';
import { describeDiaperChange } from '../../core/child-display';
import { BabyLines } from './baby-lines';
import { BabyLine, DiaperChangeTimelineRow, DiaperChangeTimelineBaby } from './timeline.model';

/** A diaper line's text: a row per baby ("Baby A: wet diaper"), and who logged it. */
@Component({
  selector: 'app-diaper-change-entry-body',
  imports: [BabyLines],
  template: `<app-baby-lines [babyLines]="babyLines()" [loggedBy]="row().loggedBy" />`,
})
export class DiaperChangeEntryBody {
  readonly row: InputSignal<DiaperChangeTimelineRow> = input.required<DiaperChangeTimelineRow>();

  protected readonly babyLines: Signal<BabyLine[]> = computed(() =>
    this.row().babies.map((item: DiaperChangeTimelineBaby): BabyLine => ({
      baby: item.baby,
      text: describeDiaperChange(item.contents),
      detail: null,
    })),
  );
}
