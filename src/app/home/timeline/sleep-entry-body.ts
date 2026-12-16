import { Component, computed, inject, input, InputSignal, Signal } from '@angular/core';
import { IonNote } from '@ionic/angular/ion-note';
import { ClockService } from '../../core/clock.service';
import { formatTimeSince } from '../../core/time';
import { LoggedBy } from './logged-by';
import { TimelineNote } from './timeline-note';
import { SleepTimelineRow } from './timeline.model';

/**
 * A sleep line's text: "Fell asleep" (with "Asleep 40m" under it while the sleep is running) or
 * "Woke up · slept 1h 40m", its note under it, and who logged it after the last.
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
        <span>: {{ sleepText() }}</span>
      </span>
      @if (!row().note) {
        <app-logged-by [name]="row().loggedBy" />
      }
    </div>
    @if (isAsleep()) {
      <ion-note class="block text-sm">Asleep {{ asleepForText() }}</ion-note>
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

  /** A fell-asleep line whose sleep hasn't ended yet. */
  protected readonly isAsleep: Signal<boolean> = computed(
    () => !this.row().isWakeUp && this.row().wokeUpAtMs === null,
  );

  /** "Fell asleep" or "Woke up · slept 1h 40m" */
  protected readonly sleepText: Signal<string> = computed(() => {
    const row: SleepTimelineRow = this.row();
    if (!row.isWakeUp || row.wokeUpAtMs === null) return 'Fell asleep';
    return `Woke up · slept ${formatTimeSince(new Date(row.fellAsleepAtMs), row.wokeUpAtMs)}`;
  });

  /** "40m", ticking with the clock. */
  protected readonly asleepForText: Signal<string> = computed(() =>
    formatTimeSince(new Date(this.row().fellAsleepAtMs), this.clock.nowMs()),
  );
}
