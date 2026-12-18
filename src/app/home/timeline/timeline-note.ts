import { Component, input, InputSignal } from '@angular/core';

/** A timeline entry's note, in italics, keeping its own line breaks. */
@Component({
  selector: 'app-timeline-note',
  // The note keeps its own line breaks (whitespace-pre-wrap), so it sits right against its tags.
  template: ` <span class="whitespace-pre-wrap">{{ note() }}</span> `,
  host: { class: 'block wrap-anywhere italic' },
})
export class TimelineNote {
  readonly note: InputSignal<string> = input.required<string>();
}
