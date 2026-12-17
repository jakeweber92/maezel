import { Component, computed, input, InputSignal, Signal } from '@angular/core';
import { describeBottle } from '../../core/child-display';
import { BabyLines } from './baby-lines';
import { BabyLine, BottleFeedTimelineRow, BottleFeedTimelineBaby } from './timeline.model';

/** A bottle line's text: a row per baby ("Baby A: 3 oz breast milk"), and who logged it. */
@Component({
  selector: 'app-bottle-feed-entry-body',
  imports: [BabyLines],
  template: `<app-baby-lines [babyLines]="babyLines()" [loggedBy]="row().loggedBy" />`,
})
export class BottleFeedEntryBody {
  readonly row: InputSignal<BottleFeedTimelineRow> = input.required<BottleFeedTimelineRow>();

  protected readonly babyLines: Signal<BabyLine[]> = computed(() =>
    this.row().babies.map((item: BottleFeedTimelineBaby): BabyLine => ({
      baby: item.baby,
      text: describeBottle(item.oz, item.milk),
      detail: null,
    })),
  );
}
