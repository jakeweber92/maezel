import { Component, computed, input, InputSignal, Signal } from '@angular/core';
import { describeBottle } from '../../core/child-display';
import { LoggedBy } from './logged-by';
import { TimelineNote } from './timeline-note';
import { BottleFeedTimelineRow } from './timeline.model';

/** A bottle entry's text: the baby's line, its note under it, and who logged it after the last. */
@Component({
  selector: 'app-bottle-feed-entry-body',
  imports: [LoggedBy, TimelineNote],
  template: `
    <!-- Spacing comes from classes, not from spaces here: Angular drops the line breaks between
         tags, and each piece of text sits right against its own tags. The name and the feed share
         a span, so "Baby A: 3 oz breast milk" reads as one piece, apart from who logged it. -->
    <div [style.--c]="row().baby.color">
      <span>
        <span class="font-medium text-child">{{ row().baby.name }}</span>
        <span>: {{ bottleText() }}</span>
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
export class BottleFeedEntryBody {
  readonly row: InputSignal<BottleFeedTimelineRow> = input.required<BottleFeedTimelineRow>();

  /** "3 oz breast milk" */
  protected readonly bottleText: Signal<string> = computed(() =>
    describeBottle(this.row().oz, this.row().milk),
  );
}
