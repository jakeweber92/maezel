import { Component, computed, inject, input, InputSignal, Signal } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { IonButton } from '@ionic/angular/ion-button';
import { IonCard } from '@ionic/angular/ion-card';
import { IonCardContent } from '@ionic/angular/ion-card-content';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { ChildColors } from '../../core/child-display';
import { ClockService } from '../../core/clock.service';
import { SleepService } from '../../core/sleep.service';
import { formatTimeSince, toDateTimeValue } from '../../core/time';
import { ChildRow, SleepEntryRow } from '../../database/database-rows';
import { DateTimePicker } from '../../shared/controls/date-time-picker';
import { SleepEntryModel } from './sleep-form.model';

/**
 * Awake: picks go into the form (a sleep logged after the fact, saved with Save), and "Start Sleep"
 * saves right away, from the picked Fell asleep time or now. Asleep: picks and "End Sleep" are
 * saved right away.
 */
@Component({
  selector: 'app-sleep-child-card',
  imports: [DateTimePicker, FormField, IonButton, IonCard, IonCardContent, IonItem, IonLabel],
  templateUrl: './sleep-child-card.html',
  host: { class: 'contents' },
})
export class SleepChildCard {
  protected readonly sleepService: SleepService = inject(SleepService);
  protected readonly clock: ClockService = inject(ClockService);

  readonly child: InputSignal<ChildRow> = input.required<ChildRow>();
  readonly colors: InputSignal<ChildColors> = input.required<ChildColors>();
  /** This child's fields in the parent's Signal Form. */
  readonly entry: InputSignal<FieldTree<SleepEntryModel>> =
    input.required<FieldTree<SleepEntryModel>>();

  protected readonly formatTimeSince: typeof formatTimeSince = formatTimeSince;

  protected readonly runningSleep: Signal<SleepEntryRow | null> = computed(() =>
    this.sleepService.getRunningSleepForChild(this.child().id),
  );
  protected readonly fellAsleepValue: Signal<string> = computed(() => {
    const runningSleep: SleepEntryRow | null = this.runningSleep();
    return runningSleep ? toDateTimeValue(new Date(runningSleep.happened_at)) : '';
  });

  protected async startSleep(): Promise<void> {
    const fellAsleepAt: string = this.entry().fellAsleepAt().value() || new Date().toISOString();
    const isSaved: boolean = await this.sleepService.saveSleeps(
      [this.child().id],
      fellAsleepAt,
      null,
    );
    if (!isSaved) return;
    this.entry().fellAsleepAt().value.set('');
    this.entry().wokeUpAt().value.set('');
  }

  protected async wakeUpNow(): Promise<void> {
    await this.sleepService.setSleepsEndedAt([this.child().id], new Date().toISOString());
  }

  protected async setFellAsleepAt(fellAsleepAt: string): Promise<void> {
    await this.sleepService.setSleepStartTime(this.child().id, fellAsleepAt);
  }

  protected async setWokeUpAt(wokeUpAt: string): Promise<void> {
    await this.sleepService.setSleepsEndedAt([this.child().id], wokeUpAt);
  }
}
