import {
  afterNextRender,
  Component,
  computed,
  inject,
  Injector,
  input,
  InputSignal,
  output,
  OutputEmitterRef,
  Signal,
  viewChild,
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
 * Awake: picking Fell asleep opens Woke up. The button saves a running sleep from now (Asleep Now) or
 * from Fell asleep (Start Sleep), or a finished one with both times (Save Sleep).
 * Asleep: a new Fell asleep time is saved right away; the button ends the sleep now (Woke Up Now) or
 * at Woke up (End Sleep).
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
  private readonly injector: Injector = inject(Injector);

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

  private readonly wokeUpPicker: Signal<ChildDateTimePicker | undefined> =
    viewChild<ChildDateTimePicker>('wokeUpPicker');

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
    getChildTime(this.entry().wokeUpAt().value(), this.sharedWokeUpAt()),
  );
  protected readonly isWokeUpShown: Signal<boolean> = computed(() => {
    const isAsleep: boolean = this.runningSleep() !== null;
    const hasFellAsleepTime: boolean = this.fellAsleepTime() !== '';
    return isAsleep || hasFellAsleepTime;
  });
  protected readonly buttonLabel: Signal<string> = computed(() => this.getButtonLabel());
  /** How long the sleep is (so far, or with the picked times), or null while awake. */
  protected readonly sleepLengthText: Signal<string | null> = computed(() =>
    this.getSleepLengthText(),
  );

  private getButtonLabel(): string {
    const isAsleep: boolean = this.runningSleep() !== null;
    const hasFellAsleepTime: boolean = this.fellAsleepTime() !== '';
    const hasWokeUpTime: boolean = this.wokeUpTime() !== '';
    if (isAsleep && hasWokeUpTime) return 'End Sleep';
    if (isAsleep) return 'Woke Up Now';
    if (hasFellAsleepTime && hasWokeUpTime) return 'Save Sleep';
    if (hasFellAsleepTime) return 'Start Sleep';
    return 'Asleep Now';
  }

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

  protected async setFellAsleepAt(fellAsleepAt: string): Promise<void> {
    await this.sleepService.setSleepStartTime(this.child().id, fellAsleepAt);
  }

  /** The first Fell asleep picked opens Woke up straight away (it appears once Fell asleep is set). */
  protected openWokeUpPicker(): void {
    const isWokeUpEmpty: boolean = this.wokeUpTime() === '';
    if (isWokeUpEmpty) {
      afterNextRender(() => this.wokeUpPicker()?.open(), { injector: this.injector });
    }
  }
}
