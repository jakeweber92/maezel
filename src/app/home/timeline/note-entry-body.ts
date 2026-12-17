import { Component, input, InputSignal } from '@angular/core';
import { LoggedBy } from './logged-by';
import { TimelineNote } from './timeline-note';
import { NoteTimelineRow } from './timeline.model';

/** A note line's text: the babies it's for (if any), the note, then who logged it. */
@Component({
  selector: 'app-note-entry-body',
  imports: [LoggedBy, TimelineNote],
  template: `
    <!-- " · " keeps its spaces: Angular only drops text that's all spaces. -->
    @if (row().babies.length) {
      <div>
        @for (baby of row().babies; track $index; let isFirst = $first) {
          @if (!isFirst) {
            <span> · </span>
          }
          <span class="font-medium text-child" [style.--c]="baby.color">{{ baby.name }}</span>
        }
      </div>
    }
    <app-timeline-note [note]="row().note">
      <app-logged-by [name]="row().loggedBy" />
    </app-timeline-note>
  `,
})
export class NoteEntryBody {
  readonly row: InputSignal<NoteTimelineRow> = input.required<NoteTimelineRow>();
}
