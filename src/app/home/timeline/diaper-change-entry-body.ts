import { Component, computed, input, InputSignal, Signal } from '@angular/core';
import { describeDiaperChange } from '../../core/child-display';
import { LoggedBy } from './logged-by';
import { TimelineNote } from './timeline-note';
import { DiaperChangeTimelineRow } from './timeline.model';

/** A diaper change entry's text: the baby's line, its note under it, and who logged it after the last. */
@Component({
  selector: 'app-diaper-change-entry-body',
  imports: [LoggedBy, TimelineNote],
  template: `
    <!-- Spacing comes from classes, not from spaces here: Angular drops the line breaks between
         tags, and each piece of text sits right against its own tags. The name and the change
         share a span, so "Baby A: wet and dirty diaper" reads as one piece, apart from who logged it. -->
    <div [style.--c]="row().baby.color">
      <span>
        <span class="font-medium text-child">{{ row().baby.name }}</span>
        <span>: {{ diaperChangeText() }}</span>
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
export class DiaperChangeEntryBody {
  readonly row: InputSignal<DiaperChangeTimelineRow> = input.required<DiaperChangeTimelineRow>();

  /** "wet and dirty diaper" */
  protected readonly diaperChangeText: Signal<string> = computed(() =>
    describeDiaperChange(this.row().contents),
  );
}
