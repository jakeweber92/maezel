import { Component, computed, input, InputSignal, Signal } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { IonCard } from '@ionic/angular/ion-card';
import { IonCardContent } from '@ionic/angular/ion-card-content';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonToggle } from '@ionic/angular/ion-toggle';
import { ChildColors } from '../../core/child-display';
import { formatTimeSince } from '../../core/time';
import { ChildRow } from '../../database/database-rows';
import { ChildDateTimePicker, getChildTime } from '../../shared/controls/child-date-time-picker';
import { PastSleepEntryModel } from './past-sleep-form.model';

/**
 * One baby's past sleep: when they fell asleep and woke up, and how long that was. With several
 * babies each starts off, and is turned on with their switch or by changing a time.
 */
@Component({
  selector: 'app-past-sleep-child-card',
  imports: [ChildDateTimePicker, FormField, IonCard, IonCardContent, IonItem, IonLabel, IonToggle],
  templateUrl: './past-sleep-child-card.html',
  host: { class: 'contents' },
})
export class PastSleepChildCard {
  readonly child: InputSignal<ChildRow> = input.required<ChildRow>();
  readonly colors: InputSignal<ChildColors> = input.required<ChildColors>();
  /** This child's fields in the parent's Signal Form. */
  readonly entry: InputSignal<FieldTree<PastSleepEntryModel>> =
    input.required<FieldTree<PastSleepEntryModel>>();
  readonly sharedFellAsleepAt: InputSignal<string> = input.required<string>();
  readonly sharedWokeUpAt: InputSignal<string> = input.required<string>();
  /** Adding several babies: a switch to include them. */
  readonly hasIncludeSwitch: InputSignal<boolean> = input(false);

  /** How long the sleep was, once both times are picked. */
  protected readonly sleepLengthText: Signal<string | null> = computed(() => {
    const fellAsleepAt: string = getChildTime(
      this.entry().fellAsleepAt().value(),
      this.sharedFellAsleepAt(),
    );
    const wokeUpAt: string = getChildTime(this.entry().wokeUpAt().value(), this.sharedWokeUpAt());
    const hasBothTimes: boolean = fellAsleepAt !== '' && wokeUpAt !== '';
    if (hasBothTimes) return formatTimeSince(fellAsleepAt, Date.parse(wokeUpAt));
    return null;
  });

  protected includeInSleep(): void {
    this.entry().isIncluded().value.set(true);
  }
}
