import { Component, output, OutputEmitterRef, signal, WritableSignal } from '@angular/core';
import { Tab, TabSwitcher } from '../../shared/controls/tab-switcher';
import { TimerOrPast } from '../add-sheet.model';
import { PastSleepForm } from '../past-sleep-form/past-sleep-form';
import { SleepForm } from '../sleep-form/sleep-form';

/**
 * The Sleep tab: Timer (a sleep going now: fell asleep, woke up) or Past sleep (one that already
 * happened). Timer shows first; each keeps what was entered until the sheet closes.
 */
@Component({
  selector: 'app-sleep-tab',
  imports: [PastSleepForm, SleepForm, TabSwitcher],
  template: `
    <div class="ion-padding-horizontal ion-padding-top">
      <app-tab-switcher [(selected)]="shownSubtab" [tabs]="subtabs" />
    </div>
    <app-sleep-form
      class="flex grow flex-col"
      [class.hidden!]="shownSubtab() !== 'timer'"
      (saved)="saved.emit()"
    />
    <app-past-sleep-form
      class="flex grow flex-col"
      [class.hidden!]="shownSubtab() !== 'past'"
      (saved)="saved.emit()"
    />
  `,
})
export class SleepTab {
  /** Emitted after a save (the sheet closes). */
  readonly saved: OutputEmitterRef<void> = output<void>();

  protected readonly shownSubtab: WritableSignal<TimerOrPast> = signal<TimerOrPast>('timer');
  protected readonly subtabs: Tab<TimerOrPast>[] = [
    { id: 'timer', label: 'Timer' },
    { id: 'past', label: 'Past sleep' },
  ];
}
