import { Component, input, InputSignal } from '@angular/core';
import { LoggedBy } from './logged-by';
import { TimelineNote } from './timeline-note';
import { NoteTimelineRow } from './timeline.model';

/** A note entry's text: the note, with who logged it after it. */
@Component({
  selector: 'app-note-entry-body',
  imports: [LoggedBy, TimelineNote],
  template: `
    <app-timeline-note [note]="row().note">
      <app-logged-by [name]="row().loggedBy" />
    </app-timeline-note>
  `,
})
export class NoteEntryBody {
  readonly row: InputSignal<NoteTimelineRow> = input.required<NoteTimelineRow>();
}
