import {
  Component,
  computed,
  inject,
  input,
  InputSignal,
  output,
  OutputEmitterRef,
  Signal,
} from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { IonButton } from '@ionic/angular/ion-button';
import { IonCard } from '@ionic/angular/ion-card';
import { IonCardContent } from '@ionic/angular/ion-card-content';
import { IonIcon } from '@ionic/angular/ion-icon';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { closeOutline } from 'ionicons/icons';
import { ChildColors } from '../../core/child-display';
import { ClockService } from '../../core/clock.service';
import { SleepService } from '../../core/sleep.service';
import { formatTimeSince, toDateTimeValue } from '../../core/time';
import { ChildRow, SleepEntryRow } from '../../database/database-rows';
import { ChildDateTimePicker } from '../../shared/controls/child-date-time-picker';
import { DateTimePicker } from '../../shared/controls/date-time-picker';
import { SleepEntryModel } from './sleep-form.model';

/**
 * Awake: Start Sleep starts the sleep at the Fell asleep time, or now. Asleep: a new Fell asleep
 * time is saved right away; End Sleep ends it at the Woke up time, or now.
 */
@Component({
  selector: 'app-sleep-child-card',
  imports: [
    ChildDateTimePicker,
    DateTimePicker,
    FormField,
    IonButton,
    IonCard,
    IonCardContent,
    IonIcon,
    IonItem,
    IonLabel,
  ],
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
  readonly sharedFellAsleepAt: InputSignal<string> = input.required<string>();
  readonly sharedWokeUpAt: InputSignal<string> = input.required<string>();
  readonly startPressed: OutputEmitterRef<void> = output<void>();
  readonly endPressed: OutputEmitterRef<void> = output<void>();
  readonly removed: OutputEmitterRef<void> = output<void>();

  protected readonly formatTimeSince: typeof formatTimeSince = formatTimeSince;
  protected readonly removeIcon: string = closeOutline;

  protected readonly runningSleep: Signal<SleepEntryRow | null> = computed(() =>
    this.sleepService.getRunningSleepForChild(this.child().id),
  );
  protected readonly fellAsleepValue: Signal<string> = computed(() => {
    const runningSleep: SleepEntryRow | null = this.runningSleep();
    return runningSleep ? toDateTimeValue(new Date(runningSleep.happened_at)) : '';
  });

  protected async setFellAsleepAt(fellAsleepAt: string): Promise<void> {
    await this.sleepService.setSleepStartTime(this.child().id, fellAsleepAt);
  }
}
