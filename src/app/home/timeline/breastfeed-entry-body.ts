import { Component, computed, input, InputSignal, Signal } from '@angular/core';
import { describeBreastfeed } from '../../core/child-display';
import { BabiesLineText, getBabiesTexts } from './babies-line-text';
import { LoggedBy } from './logged-by';
import { BabiesText, BreastfeedTimelineRow, BreastfeedTimelineBaby } from './timeline.model';

/** A breastfeed line's text: "Baby A: Breastfed 16 min" (or each baby's), then who logged it. */
@Component({
  selector: 'app-breastfeed-entry-body',
  imports: [BabiesLineText, LoggedBy],
  template: `
    <app-babies-line-text [babiesTexts]="babiesTexts()" />
    <app-logged-by [name]="row().loggedBy" />
  `,
})
export class BreastfeedEntryBody {
  readonly row: InputSignal<BreastfeedTimelineRow> = input.required<BreastfeedTimelineRow>();

  protected readonly babiesTexts: Signal<BabiesText[]> = computed(() =>
    getBabiesTexts(
      this.row().babies.map((item: BreastfeedTimelineBaby) => ({
        baby: item.baby,
        text: describeBreastfeed(item.minutes),
      })),
    ),
  );
}
