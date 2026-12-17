import { Component, computed, input, InputSignal, Signal } from '@angular/core';
import { BabiesLineText } from './babies-line-text';
import { LoggedBy } from './logged-by';
import { TimelineNote } from './timeline-note';
import { BabiesText, NoteTimelineRow } from './timeline.model';

/** A note line's text: the babies it's for (if any), the note, then who logged it. */
@Component({
  selector: 'app-note-entry-body',
  imports: [BabiesLineText, LoggedBy, TimelineNote],
  template: `
    @if (row().babies.length) {
      <app-babies-line-text class="block" [babiesTexts]="babiesTexts()" />
    }
    <app-timeline-note [note]="row().note">
      <app-logged-by [name]="row().loggedBy" />
    </app-timeline-note>
  `,
})
export class NoteEntryBody {
  readonly row: InputSignal<NoteTimelineRow> = input.required<NoteTimelineRow>();

  /** "Baby A · Baby B": just the names. */
  protected readonly babiesTexts: Signal<BabiesText[]> = computed(() => [
    { babies: this.row().babies, text: '' },
  ]);
}
