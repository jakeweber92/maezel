import { Component, output, OutputEmitterRef, signal, WritableSignal } from '@angular/core';
import { Tab, TabSwitcher } from '../../shared/controls/tab-switcher';
import { TimerOrPast } from '../add-sheet.model';
import { BreastTimerForm } from '../breast-timer-form/breast-timer-form';
import { PastFeedForm } from '../past-feed-form/past-feed-form';

/**
 * The Breast tab: Timer (the stopwatches, for a feed going now) or Past feed (one that already
 * happened). Timer shows first; each keeps what was entered until the sheet closes.
 */
@Component({
  selector: 'app-breast-tab',
  imports: [BreastTimerForm, PastFeedForm, TabSwitcher],
  template: `
    <div class="ion-padding-horizontal ion-padding-top">
      <app-tab-switcher [(selected)]="shownSubtab" [tabs]="subtabs" />
    </div>
    <app-breast-timer-form
      class="flex grow flex-col"
      [class.hidden!]="shownSubtab() !== 'timer'"
      (saved)="saved.emit()"
      (breastfeedDiscarded)="saved.emit()"
    />
    <app-past-feed-form
      class="flex grow flex-col"
      [class.hidden!]="shownSubtab() !== 'past'"
      (saved)="saved.emit()"
    />
  `,
})
export class BreastTab {
  /** Emitted after a save or a discard (the sheet closes). */
  readonly saved: OutputEmitterRef<void> = output<void>();

  protected readonly shownSubtab: WritableSignal<TimerOrPast> = signal<TimerOrPast>('timer');
  protected readonly subtabs: Tab<TimerOrPast>[] = [
    { id: 'timer', label: 'Timer' },
    { id: 'past', label: 'Past feed' },
  ];
}
