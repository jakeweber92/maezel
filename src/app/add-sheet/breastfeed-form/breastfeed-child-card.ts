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
import { getMaxBreastfeedMinutes } from '../../core/breastfeed.service';
import { ChildColors } from '../../core/child-display';
import { ClockService } from '../../core/clock.service';
import { UnsavedBreastfeed } from '../../core/models';
import { formatStopwatch, toDateTimeValue } from '../../core/time';
import { ChildRow } from '../../database/database-rows';
import { ChildDateTimePicker } from '../../shared/controls/child-date-time-picker';
import { ScrollPicker, ScrollPickerOption } from '../../shared/controls/scroll-picker';
import { StopwatchOrb } from '../stopwatch-orb';

/**
 * One baby's feed in the form: its start and how long, which only change the form until Save. A
 * start picked while how long is still 0:00 fills it in with the time since that start; otherwise
 * neither moves the other. Start (Resume on a finished feed) starts the stopwatch from them.
 */
@Component({
  selector: 'app-breastfeed-child-card',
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
  templateUrl: './breastfeed-child-card.html',
  host: { class: 'contents' },
})
export class BreastfeedChildCard {
  private readonly clock: ClockService = inject(ClockService);

  readonly child: InputSignal<ChildRow> = input.required<ChildRow>();
  readonly colors: InputSignal<ChildColors> = input.required<ChildColors>();
  /** This child's fields in the parent's Signal Form. */
  readonly entry: InputSignal<FieldTree<UnsavedBreastfeed>> =
    input.required<FieldTree<UnsavedBreastfeed>>();
  /** The start this baby follows until theirs is picked, or null. */
  readonly sharedStartedAt: InputSignal<string | null> = input<string | null>(null);
  readonly isBusy: InputSignal<boolean> = input(false);
  /** Whether the time sits in a circle (StopwatchOrb); off for two rows of cards, to save room. */
  readonly hasStopwatchCircle: InputSignal<boolean> = input(true);
  /** Off when editing a finished feed. */
  readonly hasRemoveButton: InputSignal<boolean> = input(true);
  /** "Start", or "Resume" on a finished feed. */
  readonly startLabel: InputSignal<string> = input('Start');
  readonly removed: OutputEmitterRef<void> = output<void>();
  readonly startPressed: OutputEmitterRef<void> = output<void>();

  protected readonly removeIcon: string = closeOutline;

  private readonly ownStartedAt: Signal<string | null> = computed(() =>
    this.entry().unsavedStartedAt().value(),
  );
  private readonly startedAt: Signal<string | null> = computed(
    () => this.ownStartedAt() ?? this.sharedStartedAt(),
  );
  private readonly minutes: Signal<number> = computed(() => this.entry().unsavedMinutes().value());
  protected readonly hasPicks: Signal<boolean> = computed(
    () => this.ownStartedAt() !== null || this.minutes() > 0,
  );
  protected readonly stopwatchText: Signal<string> = computed(() =>
    formatStopwatch(this.minutes() * 60000),
  );
  /** What's wrong with this baby's feed (from the form's validation), if anything. */
  protected readonly errorMessage: Signal<string | null> = computed(() => {
    const firstError: ValidationError | undefined = this.entry()().errors()[0];
    if (firstError) return firstError.message ?? null;
    return null;
  });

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
  /** No later than how long before now, so the feed doesn't end in the future. */
  protected readonly latestStart: Signal<string> = computed(() =>
    toDateTimeValue(new Date(this.clock.nowMs() - this.minutes() * 60000)),
  );

  protected openMinutes(): void {
    const maxMinutes: number = getMaxBreastfeedMinutes(this.startedAt(), this.clock.nowMs());
    const options: ScrollPickerOption<number>[] = [];
    for (let minutes: number = 0; minutes <= maxMinutes; minutes++) {
      options.push({ value: minutes, label: `${minutes} min` });
    }
    this.openedMinuteOptions.set(options);
    this.openedMinutes.set(Math.min(this.minutes(), maxMinutes));
    this.isPickingMinutes.set(true);
  }

  protected pickMinutes(minutes: number): void {
    this.isPickingMinutes.set(false);
    this.entry().unsavedMinutes().value.set(minutes);
  }

  /** A pick is always a time: null only stands for "follows the shared start". */
  protected pickStart(startedAt: string | null): void {
    if (startedAt === null) return;
    const startedAtIso: string = new Date(startedAt).toISOString();
    this.entry().unsavedStartedAt().value.set(startedAtIso);
    if (this.minutes() === 0) {
      this.entry()
        .unsavedMinutes()
        .value.set(getMaxBreastfeedMinutes(startedAtIso, this.clock.nowMs()));
    }
  }
}
