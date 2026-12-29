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
 * A baby's Woke up time, which counts only once Woke up shows on their card: while they're asleep,
 * or once they have a Fell asleep time. '' means none.
 */
export function getWokeUpTime(
  isAsleep: boolean,
  fellAsleepTime: string,
  ownWokeUpAt: string | null,
  sharedWokeUpAt: string,
): string {
  const isWokeUpShown: boolean = isAsleep || fellAsleepTime !== '';
  if (isWokeUpShown) return getChildTime(ownWokeUpAt, sharedWokeUpAt);
  return '';
}

/**
 * Awake: Woke up shows once Fell asleep is picked. Save starts a running sleep from Fell asleep, or
 * saves a finished one with both times.
 * Asleep: a new Fell asleep time is saved right away; Save ends the sleep at Woke up.
 * The Now buttons only fill a time in with now.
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
  readonly savePressed: OutputEmitterRef<void> = output<void>();
  readonly removed: OutputEmitterRef<void> = output<void>();

  protected readonly removeIcon: string = closeOutline;

  protected readonly runningSleep: Signal<SleepEntryRow | null> = computed(() =>
    this.sleepService.getRunningSleepForChild(this.child().id),
  );
  protected readonly fellAsleepValue: Signal<string> = computed(() => {
    const runningSleep: SleepEntryRow | null = this.runningSleep();
    return runningSleep ? toDateTimeValue(new Date(runningSleep.happened_at)) : '';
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
  private readonly fellAsleepTime: Signal<string> = computed(() =>
    getChildTime(this.entry().fellAsleepAt().value(), this.sharedFellAsleepAt()),
  );
  private readonly wokeUpTime: Signal<string> = computed(() =>
    getWokeUpTime(
      this.runningSleep() !== null,
      this.fellAsleepTime(),
      this.entry().wokeUpAt().value(),
      this.sharedWokeUpAt(),
    ),
  );
  protected readonly isWokeUpShown: Signal<boolean> = computed(() => {
    const isAsleep: boolean = this.runningSleep() !== null;
    const hasFellAsleepTime: boolean = this.fellAsleepTime() !== '';
    return isAsleep || hasFellAsleepTime;
  });
  /** Asleep babies need a Woke up time to save, awake babies a Fell asleep time. */
  protected readonly isSaveDisabled: Signal<boolean> = computed(() => {
    const isAsleep: boolean = this.runningSleep() !== null;
    const isMissingWokeUpTime: boolean = isAsleep && this.wokeUpTime() === '';
    const isMissingFellAsleepTime: boolean = !isAsleep && this.fellAsleepTime() === '';
    const isBusy: boolean = this.sleepService.isSaving();
    const isInvalid: boolean = this.entry()().invalid();
    return isMissingWokeUpTime || isMissingFellAsleepTime || isBusy || isInvalid;
  });
  /** How long the sleep is (so far, or with the picked times), or null while awake. */
  protected readonly sleepLengthText: Signal<string | null> = computed(() =>
    this.getSleepLengthText(),
  );

  private getSleepLengthText(): string | null {
    const runningSleep: SleepEntryRow | null = this.runningSleep();
    const fellAsleepTime: string = this.fellAsleepTime();
    const wokeUpTime: string = this.wokeUpTime();
    const hasWokeUpTime: boolean = wokeUpTime !== '';
    const hasBothPickedTimes: boolean = fellAsleepTime !== '' && hasWokeUpTime;
    if (runningSleep && hasWokeUpTime) {
      return formatTimeSince(runningSleep.happened_at, Date.parse(wokeUpTime));
    }
    if (runningSleep) return formatTimeSince(runningSleep.happened_at, this.clock.nowMs());
    if (hasBothPickedTimes) return formatTimeSince(fellAsleepTime, Date.parse(wokeUpTime));
    return null;
  }

  protected setFellAsleepNow(): void {
    this.entry()
      .fellAsleepAt()
      .value.set(toDateTimeValue(new Date(this.clock.nowMs())));
  }

  protected setWokeUpNow(): void {
    this.entry()
      .wokeUpAt()
      .value.set(toDateTimeValue(new Date(this.clock.nowMs())));
  }

  protected async setFellAsleepAt(fellAsleepAt: string): Promise<void> {
    await this.sleepService.setSleepStartTime(this.child().id, fellAsleepAt);
  }
}
