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
import { ChildDateTimePicker, getChildTime } from '../../shared/controls/child-date-time-picker';
import { DateTimePicker } from '../../shared/controls/date-time-picker';
import { SleepEntryModel } from './sleep-form.model';

/**
 * One baby's sleep timer. Awake: Fell asleep (now, or a picked time) and Start Sleep. Asleep: how
 * long so far, Fell asleep (a new pick moves the start right away), Woke up (now, or a picked time)
 * and End Sleep; the × throws the sleep away.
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
  private readonly clock: ClockService = inject(ClockService);

  readonly child: InputSignal<ChildRow> = input.required<ChildRow>();
  readonly colors: InputSignal<ChildColors> = input.required<ChildColors>();
  /** This child's fields in the parent's Signal Form. */
  readonly entry: InputSignal<FieldTree<SleepEntryModel>> =
    input.required<FieldTree<SleepEntryModel>>();
  readonly sharedFellAsleepAt: InputSignal<string> = input.required<string>();
  readonly sharedWokeUpAt: InputSignal<string> = input.required<string>();
  /** Start Sleep or End Sleep was tapped. */
  readonly sleepToggled: OutputEmitterRef<void> = output<void>();
  readonly removed: OutputEmitterRef<void> = output<void>();

  protected readonly removeIcon: string = closeOutline;

  protected readonly runningSleep: Signal<SleepEntryRow | null> = computed(() =>
    this.sleepService.getRunningSleepForChild(this.child().id),
  );
  protected readonly buttonLabel: Signal<string> = computed(() => {
    if (this.runningSleep()) return 'End Sleep';
    return 'Start Sleep';
  });
  protected readonly fellAsleepValue: Signal<string> = computed(() => {
    const runningSleep: SleepEntryRow | null = this.runningSleep();
    if (runningSleep === null) return '';
    return toDateTimeValue(new Date(runningSleep.happened_at));
  });
  /** A running sleep can't be moved to before the baby's last sleep ended. */
  protected readonly earliestFellAsleep: Signal<string | undefined> = computed(() => {
    const lastFinishedSleep: SleepEntryRow | null = this.sleepService.getLastFinishedSleepForChild(
      this.child().id,
    );
    if (lastFinishedSleep?.sleeps.ended_at) {
      return toDateTimeValue(new Date(lastFinishedSleep.sleeps.ended_at));
    }
    return undefined;
  });
  /** How long the sleep is so far (or until the picked Woke up), or null while awake. */
  protected readonly sleepLengthText: Signal<string | null> = computed(() => {
    const runningSleep: SleepEntryRow | null = this.runningSleep();
    const wokeUpAt: string = getChildTime(this.entry().wokeUpAt().value(), this.sharedWokeUpAt());
    const hasWokeUpTime: boolean = wokeUpAt !== '';
    if (runningSleep && hasWokeUpTime) {
      return formatTimeSince(runningSleep.happened_at, Date.parse(wokeUpAt));
    }
    if (runningSleep) return formatTimeSince(runningSleep.happened_at, this.clock.nowMs());
    return null;
  });

  protected async setFellAsleepAt(fellAsleepAt: string): Promise<void> {
    await this.sleepService.setSleepStartTime(this.child().id, fellAsleepAt);
  }
}
