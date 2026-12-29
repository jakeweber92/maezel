import {
  Component,
  computed,
  inject,
  input,
  InputSignal,
  output,
  OutputEmitterRef,
  Signal,
  signal,
  WritableSignal,
} from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { IonCard } from '@ionic/angular/ion-card';
import { IonCardContent } from '@ionic/angular/ion-card-content';
import { IonIcon } from '@ionic/angular/ion-icon';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { closeOutline } from 'ionicons/icons';
import {
  BreastfeedService,
  getMaxBreastfeedMinutes,
  isStopwatchCounting,
  MAX_BREASTFEED_MINUTES,
} from '../../core/breastfeed.service';
import { ChildColors } from '../../core/child-display';
import { ClockService } from '../../core/clock.service';
import { formatStopwatch, toDateTimeValue } from '../../core/time';
import { ChildRow, RunningBreastfeedRow } from '../../database/database-rows';
import { DateTimePicker } from '../../shared/controls/date-time-picker';
import { ScrollPicker, ScrollPickerOption } from '../../shared/controls/scroll-picker';
import { StopwatchOrb } from '../stopwatch-orb';

/**
 * One baby's stopwatch, shared live by both phones. A feed going can be paused and resumed, and its
 * start and how long are saved as they're picked: how long keeps the start, and the start keeps the
 * paused time. A baby with no feed going has Start.
 */
@Component({
  selector: 'app-breast-timer-child-card',
  imports: [
    DateTimePicker,
    ScrollPicker,
    StopwatchOrb,
    IonButton,
    IonCard,
    IonCardContent,
    IonIcon,
    IonItem,
    IonLabel,
  ],
  templateUrl: './breast-timer-child-card.html',
  host: { class: 'contents' },
})
export class BreastTimerChildCard {
  private readonly breastfeedService: BreastfeedService = inject(BreastfeedService);
  private readonly clock: ClockService = inject(ClockService);

  readonly child: InputSignal<ChildRow> = input.required<ChildRow>();
  readonly colors: InputSignal<ChildColors> = input.required<ChildColors>();
  /** The baby's feed going, or null. */
  readonly runningBreastfeed: InputSignal<RunningBreastfeedRow | null> =
    input.required<RunningBreastfeedRow | null>();
  readonly isBusy: InputSignal<boolean> = input(false);
  /** Whether the time sits in a circle (StopwatchOrb); off for two rows of cards, to save room. */
  readonly hasStopwatchCircle: InputSignal<boolean> = input(true);
  /** The feed is over the limit, so Done & Save can't save it. */
  readonly tooLongMessage: InputSignal<string | null> = input<string | null>(null);
  readonly removed: OutputEmitterRef<void> = output<void>();
  readonly stopwatchToggled: OutputEmitterRef<void> = output<void>();

  protected readonly removeIcon: string = closeOutline;

  protected readonly isCounting: Signal<boolean> = computed(() => {
    const runningBreastfeed: RunningBreastfeedRow | null = this.runningBreastfeed();
    return runningBreastfeed !== null && isStopwatchCounting(runningBreastfeed);
  });
  private readonly stopwatchMs: Signal<number> = computed(() =>
    this.breastfeedService.getStopwatchMsForChild(this.child().id, this.clock.nowMs()),
  );
  protected readonly stopwatchText: Signal<string> = computed(() =>
    formatStopwatch(this.stopwatchMs()),
  );
  protected readonly buttonLabel: Signal<string> = computed(() => {
    if (this.isCounting()) return 'Pause';
    if (this.runningBreastfeed()) return 'Resume';
    return 'Start';
  });

  protected readonly isPickingMinutes: WritableSignal<boolean> = signal(false);
  /** Taken when the wheel opens, so it doesn't move while it's open. */
  protected readonly openedMinuteOptions: WritableSignal<ScrollPickerOption<number>[]> = signal<
    ScrollPickerOption<number>[]
  >([]);
  protected readonly openedMinutes: WritableSignal<number> = signal(0);

  protected readonly startedValue: Signal<string> = computed(() => {
    const runningBreastfeed: RunningBreastfeedRow | null = this.runningBreastfeed();
    if (runningBreastfeed === null) return '';
    return toDateTimeValue(new Date(runningBreastfeed.happened_at));
  });
  /** No earlier than where the stopwatch would read the limit. */
  protected readonly earliestStart: Signal<string | undefined> = computed(() => {
    const runningBreastfeed: RunningBreastfeedRow | null = this.runningBreastfeed();
    if (runningBreastfeed === null) return undefined;
    const latestStartMs: number = Date.parse(runningBreastfeed.happened_at) + this.stopwatchMs();
    return toDateTimeValue(new Date(latestStartMs - MAX_BREASTFEED_MINUTES * 60000));
  });
  /** No later than where the stopwatch would read 0:00. */
  protected readonly latestStart: Signal<string | undefined> = computed(() => {
    const runningBreastfeed: RunningBreastfeedRow | null = this.runningBreastfeed();
    if (runningBreastfeed === null) return undefined;
    return toDateTimeValue(
      new Date(Date.parse(runningBreastfeed.happened_at) + this.stopwatchMs()),
    );
  });

  protected openMinutes(): void {
    const startedAt: string | null = this.runningBreastfeed()?.happened_at ?? null;
    const maxMinutes: number = getMaxBreastfeedMinutes(startedAt, this.clock.nowMs());
    const options: ScrollPickerOption<number>[] = [];
    for (let minutes: number = 0; minutes <= maxMinutes; minutes++) {
      options.push({ value: minutes, label: `${minutes} min` });
    }
    this.openedMinuteOptions.set(options);
    this.openedMinutes.set(Math.min(Math.floor(this.stopwatchMs() / 60000), maxMinutes));
    this.isPickingMinutes.set(true);
  }

  protected async pickMinutes(minutes: number): Promise<void> {
    this.isPickingMinutes.set(false);
    if (minutes === Math.floor(this.stopwatchMs() / 60000)) return;
    await this.breastfeedService.setStopwatchMinutes(this.child().id, minutes);
  }

  protected async pickStart(startedAt: string): Promise<void> {
    await this.breastfeedService.setStopwatchStartTime(
      this.child().id,
      new Date(startedAt).toISOString(),
    );
  }
}
