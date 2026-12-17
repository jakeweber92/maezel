import { Component, computed, input, InputSignal, Signal } from '@angular/core';
import { describeBottle } from '../../core/child-display';
import { BabiesLineText, getBabiesTexts } from './babies-line-text';
import { LoggedBy } from './logged-by';
import { BabiesText, BottleFeedTimelineRow, BottleFeedTimelineBaby } from './timeline.model';

/** A bottle line's text: "Baby A: 3 oz breast milk" (or each baby's), then who logged it. */
@Component({
  selector: 'app-bottle-feed-entry-body',
  imports: [BabiesLineText, LoggedBy],
  template: `
    <app-babies-line-text [babiesTexts]="babiesTexts()" />
    <app-logged-by [name]="row().loggedBy" />
  `,
})
export class BottleFeedEntryBody {
  readonly row: InputSignal<BottleFeedTimelineRow> = input.required<BottleFeedTimelineRow>();

  protected readonly babiesTexts: Signal<BabiesText[]> = computed(() =>
    getBabiesTexts(
      this.row().babies.map((item: BottleFeedTimelineBaby) => ({
        baby: item.baby,
        text: describeBottle(item.oz, item.milk),
      })),
    ),
  );
}
