import { Component, computed, input, InputSignal, Signal } from '@angular/core';
import { describeBreastfeed } from '../../core/child-display';
import { BabyLines } from './baby-lines';
import { BabyLine, BreastfeedTimelineRow, BreastfeedTimelineBaby } from './timeline.model';

/** A breastfeed line's text: a row per baby ("Baby A: Breastfed 16 min"), and who logged it. */
@Component({
  selector: 'app-breastfeed-entry-body',
  imports: [BabyLines],
  template: `<app-baby-lines [babyLines]="babyLines()" [loggedBy]="row().loggedBy" />`,
})
export class BreastfeedEntryBody {
  readonly row: InputSignal<BreastfeedTimelineRow> = input.required<BreastfeedTimelineRow>();

  protected readonly babyLines: Signal<BabyLine[]> = computed(() =>
    this.row().babies.map((item: BreastfeedTimelineBaby): BabyLine => ({
      baby: item.baby,
      text: describeBreastfeed(item.minutes),
      detail: null,
    })),
  );
}
