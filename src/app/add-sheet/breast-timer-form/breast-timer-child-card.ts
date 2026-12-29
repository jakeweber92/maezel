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
import { FieldTree, ValidationError } from '@angular/forms/signals';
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
  MAX_BREASTFEED_MINUTES,
} from '../../core/breastfeed.service';
import { ChildColors } from '../../core/child-display';
import { ClockService } from '../../core/clock.service';
import { ChildRow, RunningBreastfeedRow } from '../../database/database-rows';
import { UnsavedBreastfeed } from '../../core/models';
import { formatStopwatch, toDateTimeValue } from '../../core/time';
import { ChildDateTimePicker } from '../../shared/controls/child-date-time-picker';
import { ScrollPicker, ScrollPickerOption } from '../../shared/controls/scroll-picker';
import { StopwatchOrb } from './stopwatch-orb';

/**
 * Before Start, picking a start or how long only changes the form. A start picked while how long is
 * still 0:00 fills it in with the time since that start; otherwise neither moves the other.
 * Once started, picks are saved: how long keeps the start, and the start keeps the paused time.
 */
@Component({
  selector: 'app-breast-timer-child-card',
  imports: [
    ChildDateTimePicker,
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
  readonly entry: InputSignal<FieldTree<UnsavedBreastfeed>> =
    input.required<FieldTree<UnsavedBreastfeed>>();
  /** The feed going on this card: none when adding a new one or editing a finished one. */
  readonly runningBreastfeed: InputSignal<RunningBreastfeedRow | null> =
    input.required<RunningBreastfeedRow | null>();
  /** The start this baby follows until theirs is picked, or null. */
  readonly sharedStartedAt: InputSignal<string | null> = input<string | null>(null);
  readonly isBusy: InputSignal<boolean> = input(false);
  /** Whether the time sits in a circle (StopwatchOrb); off for two rows of cards, to save room. */
  readonly hasStopwatchCircle: InputSignal<boolean> = input(true);
  /** Off when editing a finished feed. */
  readonly hasRemoveButton: InputSignal<boolean> = input(true);
  /** "Start", or "Resume" on a finished feed. */
  readonly startLabel: InputSignal<string> = input('Start');
  /** Why Start is off (the baby is already feeding), or null. */
  readonly startBlockedMessage: InputSignal<string | null> = input<string | null>(null);
  readonly removed: OutputEmitterRef<void> = output<void>();
  readonly stopwatchToggled: OutputEmitterRef<void> = output<void>();

  protected readonly removeIcon: string = closeOutline;

  protected readonly isStarted: Signal<boolean> = computed(() => this.runningBreastfeed() !== null);
  /** Started, or picked for this baby. */
  private readonly ownStartedAt: Signal<string | null> = computed(
    () => this.runningBreastfeed()?.happened_at ?? this.entry().unsavedStartedAt().value(),
  );
  private readonly startedAt: Signal<string | null> = computed(
    () => this.ownStartedAt() ?? this.sharedStartedAt(),
  );
  protected readonly hasPicks: Signal<boolean> = computed(
    () =>
      !this.isStarted() &&
      (this.ownStartedAt() !== null || this.entry().unsavedMinutes().value() > 0),
  );
  protected readonly isCounting: Signal<boolean> = computed(
    () => this.isStarted() && this.breastfeedService.isStopwatchCountingForChild(this.child().id),
  );
  private readonly stopwatchMs: Signal<number> = computed(() => {
    if (!this.isStarted()) {
      return this.entry().unsavedMinutes().value() * 60000;
    }
    return this.breastfeedService.getStopwatchMsForChild(this.child().id, this.clock.nowMs());
  });
  protected readonly stopwatchText: Signal<string> = computed(() =>
    formatStopwatch(this.stopwatchMs()),
  );
  protected readonly buttonLabel: Signal<string> = computed(() => {
    if (this.isCounting()) return 'Pause';
    if (this.isStarted()) return 'Resume';
    return this.startLabel();
  });

  protected readonly tooLongMessage: Signal<string | null> = computed(
    () =>
      this.entry()()
        .errors()
        .find((error: ValidationError) => error.kind === 'tooLong')?.message ?? null,
  );

  protected readonly isPickingMinutes: WritableSignal<boolean> = signal(false);
  /** Taken when the wheel opens, so it doesn't move while it's open. */
  protected readonly openedMinuteOptions: WritableSignal<ScrollPickerOption<number>[]> = signal<
    ScrollPickerOption<number>[]
  >([]);
  protected readonly openedMinutes: WritableSignal<number> = signal(0);

  protected readonly ownStartedValue: Signal<string | null> = computed(() => {
    const ownStartedAt: string | null = this.ownStartedAt();
    if (ownStartedAt === null) return null;
    return toDateTimeValue(new Date(ownStartedAt));
  });
  protected readonly sharedStartedValue: Signal<string> = computed(() => {
    const sharedStartedAt: string | null = this.sharedStartedAt();
    if (sharedStartedAt === null) return '';
    return toDateTimeValue(new Date(sharedStartedAt));
  });
  /** Started: no earlier than where the stopwatch would read the limit. */
  protected readonly earliestStart: Signal<string | undefined> = computed(() => {
    const startedAt: string | null = this.startedAt();
    if (!this.isStarted() || !startedAt) return undefined;
    const latestStartMs: number = Date.parse(startedAt) + this.stopwatchMs();
    return toDateTimeValue(new Date(latestStartMs - MAX_BREASTFEED_MINUTES * 60000));
  });
  /** No later than where the stopwatch would read 0:00 (or, before Start, end now). */
  protected readonly latestStart: Signal<string> = computed(() => {
    const startedAt: string | null = this.startedAt();
    if (!this.isStarted() || !startedAt) {
      return toDateTimeValue(new Date(this.clock.nowMs() - this.stopwatchMs()));
    }
    return toDateTimeValue(new Date(Date.parse(startedAt) + this.stopwatchMs()));
  });

  protected openMinutes(): void {
    const maxMinutes: number = getMaxBreastfeedMinutes(this.startedAt(), this.clock.nowMs());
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
    if (!this.isStarted()) {
      this.entry().unsavedMinutes().value.set(minutes);
      return;
    }
    await this.breastfeedService.setStopwatchMinutes(this.child().id, minutes);
  }

  /** A pick is always a time: null only stands for "follows the shared start". */
  protected async pickStart(startedAt: string | null): Promise<void> {
    if (startedAt === null) return;
    const startedAtIso: string = new Date(startedAt).toISOString();
    if (!this.isStarted()) {
      this.entry().unsavedStartedAt().value.set(startedAtIso);
      if (this.entry().unsavedMinutes().value() === 0) {
        this.entry()
          .unsavedMinutes()
          .value.set(getMaxBreastfeedMinutes(startedAtIso, this.clock.nowMs()));
      }
      return;
    }
    await this.breastfeedService.setStopwatchStartTime(this.child().id, startedAtIso);
  }
}
