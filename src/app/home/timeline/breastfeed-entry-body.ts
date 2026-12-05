import { Component, computed, input, InputSignal, Signal } from '@angular/core';
import { describeBreastfeed } from '../../core/child-display';
import { LoggedBy } from './logged-by';
import { TimelineNote } from './timeline-note';
import { BreastfeedTimelineRow } from './timeline.model';

/** A breastfeed entry's text: the baby's line, its note under it, and who logged it after the last. */
@Component({
  selector: 'app-breastfeed-entry-body',
  imports: [LoggedBy, TimelineNote],
  template: `
    <!-- Spacing comes from classes, not from spaces here: Angular drops the line breaks between
         tags, and each piece of text sits right against its own tags. The name and the feed share
         a span, so "Baby A: 3 oz breast milk" reads as one piece, apart from who logged it. -->
    <div [style.--c]="row().baby.color">
      <span>
        <span class="font-medium text-child">{{ row().baby.name }}</span>
        <span>: {{ breastfeedText() }}</span>
      </span>
      @if (!row().note) {
        <app-logged-by [name]="row().loggedBy" />
      }
    </div>
    @if (row().note; as note) {
      <app-timeline-note [note]="note">
        <app-logged-by [name]="row().loggedBy" />
      </app-timeline-note>
    }
  `,
})
export class BreastfeedEntryBody {
  readonly row: InputSignal<BreastfeedTimelineRow> = input.required<BreastfeedTimelineRow>();

  /** "Breastfed 16 min" */
  protected readonly breastfeedText: Signal<string> = computed(() =>
    describeBreastfeed(this.row().minutes),
  );
}
