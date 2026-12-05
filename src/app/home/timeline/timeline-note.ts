import { Component, input, InputSignal } from '@angular/core';

/**
 * A timeline entry's note, in italics, keeping its own line breaks. Anything put inside it (e.g.
 * who logged it) follows right after the note's last word.
 */
@Component({
  selector: 'app-timeline-note',
  // The note keeps its own line breaks (whitespace-pre-wrap), so it sits right against its tags.
  template: `
    <span class="whitespace-pre-wrap">{{ note() }}</span>
    <ng-content />
  `,
  host: { class: 'block wrap-anywhere italic' },
})
export class TimelineNote {
  readonly note: InputSignal<string> = input.required<string>();
}
