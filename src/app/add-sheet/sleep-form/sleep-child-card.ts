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
 * Awake: Start Sleep, or picking when they fell asleep, starts the sleep right away. Asleep: a new
 * Fell asleep time is saved right away; End Sleep ends it at the picked Woke up time, or now.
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

  /** From the picked time, or now. */
  protected async startSleep(fellAsleepAt: string = new Date().toISOString()): Promise<void> {
    await this.sleepService.saveSleeps([this.child().id], fellAsleepAt);
  }

  protected async endSleep(): Promise<void> {
    const wokeUpAt: string = this.entry().wokeUpAt().value() || new Date().toISOString();
    if (await this.sleepService.setSleepsEndedAt([this.child().id], wokeUpAt)) {
      this.entry().wokeUpAt().value.set('');
    }
  }

  protected async setFellAsleepAt(fellAsleepAt: string): Promise<void> {
    await this.sleepService.setSleepStartTime(this.child().id, fellAsleepAt);
  }
}
