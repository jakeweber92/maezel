import {
  Component,
  computed,
  input,
  InputSignal,
  Signal,
  signal,
  WritableSignal,
} from '@angular/core';
import { Tab, TabSwitcher } from '../../shared/controls/tab-switcher';
import { TimerOrPast } from '../add-sheet.model';

/**
 * The Breast and Sleep tabs' own tabs: Active Timer (something going now) or Past (something that
 * already happened), e.g. Active Timer | Past feed. The two forms are placed inside it (`timer`
 * and `past`). Active Timer shows first; each keeps what was entered until the sheet closes.
 */
@Component({
  selector: 'app-timer-or-past-tabs',
  imports: [TabSwitcher],
  template: `
    <div class="ion-padding-horizontal ion-padding-top">
      <app-tab-switcher [(selected)]="shownTab" [tabs]="tabs()" [isPillShaped]="true" />
    </div>
    <div class="flex grow flex-col" [class.hidden!]="shownTab() !== 'timer'">
      <ng-content select="[timer]" />
    </div>
    <div class="flex grow flex-col" [class.hidden!]="shownTab() !== 'past'">
      <ng-content select="[past]" />
    </div>
  `,
})
export class TimerOrPastTabs {
  /** "Past feed" or "Past sleep". */
  readonly pastLabel: InputSignal<string> = input.required<string>();

  protected readonly shownTab: WritableSignal<TimerOrPast> = signal<TimerOrPast>('timer');
  protected readonly tabs: Signal<Tab<TimerOrPast>[]> = computed(() => [
    { id: 'timer', label: 'Active Timer' },
    { id: 'past', label: this.pastLabel() },
  ]);
}
