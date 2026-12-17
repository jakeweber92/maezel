import { Component, computed, inject, input, InputSignal, Signal } from '@angular/core';
import { IonNote } from '@ionic/angular/ion-note';
import { ClockService } from '../../core/clock.service';
import { formatTimeSince } from '../../core/time';
import { LoggedBy } from './logged-by';
import { TimelineNote } from './timeline-note';
import { SleepTimelineRow } from './timeline.model';

/**
 * A sleep line's text: "Fell asleep" (with "Asleep 40m" under it while the sleep is running) or
 * "Woke up" (with "Slept 1h 40m" under it), its note under that, and who logged it after the last.
 */
@Component({
  selector: 'app-sleep-entry-body',
  imports: [IonNote, LoggedBy, TimelineNote],
  template: `
    <!-- Spacing comes from classes, not from spaces here: Angular drops the line breaks between
         tags, and each piece of text sits right against its own tags. -->
    <div [style.--c]="row().baby.color">
      <span>
        <span class="font-medium text-child">{{ row().baby.name }}</span>
        <span>: {{ row().isWakeUp ? 'Woke up' : 'Fell asleep' }}</span>
      </span>
      @if (!row().note) {
        <app-logged-by [name]="row().loggedBy" />
      }
    </div>
    @if (durationText(); as durationText) {
      <ion-note class="block text-sm">{{ durationText }}</ion-note>
    }
    @if (row().note; as note) {
      <app-timeline-note [note]="note">
        <app-logged-by [name]="row().loggedBy" />
      </app-timeline-note>
    }
  `,
})
export class SleepEntryBody {
  private readonly clock: ClockService = inject(ClockService);

  readonly row: InputSignal<SleepTimelineRow> = input.required<SleepTimelineRow>();

  /** "Slept 1h 40m" under a wake-up, "Asleep 40m" (ticking) under a sleep that's still going. */
  protected readonly durationText: Signal<string | null> = computed(() => {
    const row: SleepTimelineRow = this.row();
    if (row.isWakeUp && row.wokeUpAtMs !== null) {
      return `Slept ${formatTimeSince(new Date(row.fellAsleepAtMs), row.wokeUpAtMs)}`;
    }
    if (row.wokeUpAtMs === null) {
      return `Asleep ${formatTimeSince(new Date(row.fellAsleepAtMs), this.clock.nowMs())}`;
    }
    return null;
  });
}
