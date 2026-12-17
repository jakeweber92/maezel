import { Component, computed, input, InputSignal, Signal } from '@angular/core';
import { describeDiaperChange } from '../../core/child-display';
import { BabiesLineText, getBabiesTexts } from './babies-line-text';
import { LoggedBy } from './logged-by';
import { BabiesText, DiaperChangeTimelineRow, DiaperChangeTimelineBaby } from './timeline.model';

/** A diaper line's text: "Baby A · Baby B: wet diaper" (or each baby's), then who logged it. */
@Component({
  selector: 'app-diaper-change-entry-body',
  imports: [BabiesLineText, LoggedBy],
  template: `
    <app-babies-line-text [babiesTexts]="babiesTexts()" />
    <app-logged-by [name]="row().loggedBy" />
  `,
})
export class DiaperChangeEntryBody {
  readonly row: InputSignal<DiaperChangeTimelineRow> = input.required<DiaperChangeTimelineRow>();

  protected readonly babiesTexts: Signal<BabiesText[]> = computed(() =>
    getBabiesTexts(
      this.row().babies.map((item: DiaperChangeTimelineBaby) => ({
        baby: item.baby,
        text: describeDiaperChange(item.contents),
      })),
    ),
  );
}
