import { Component, input, InputSignal } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { IonCard } from '@ionic/angular/ion-card';
import { IonCardContent } from '@ionic/angular/ion-card-content';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonToggle } from '@ionic/angular/ion-toggle';
import { ChildColors } from '../../core/child-display';
import { ChildRow } from '../../database/database-rows';
import { ChildAmountPicker } from '../../shared/controls/child-amount-picker';
import { ChildDateTimePicker } from '../../shared/controls/child-date-time-picker';
import { PastFeedEntryModel } from './past-feed-form.model';

/**
 * One baby's past feed: when it started and how long. With several babies each starts off, and is
 * turned on with their switch or by changing either.
 */
@Component({
  selector: 'app-past-feed-child-card',
  imports: [
    ChildAmountPicker,
    ChildDateTimePicker,
    FormField,
    IonCard,
    IonCardContent,
    IonItem,
    IonLabel,
    IonToggle,
  ],
  templateUrl: './past-feed-child-card.html',
  host: { class: 'contents' },
})
export class PastFeedChildCard {
  readonly child: InputSignal<ChildRow> = input.required<ChildRow>();
  readonly colors: InputSignal<ChildColors> = input.required<ChildColors>();
  /** This child's fields in the parent's Signal Form. */
  readonly entry: InputSignal<FieldTree<PastFeedEntryModel>> =
    input.required<FieldTree<PastFeedEntryModel>>();
  /** The form's Started, which this child's start follows until it's changed. */
  readonly sharedStartedAt: InputSignal<string> = input.required<string>();
  /** The form's How long, which this child's follows until it's changed. */
  readonly sharedMinutes: InputSignal<number> = input.required<number>();
  /** Adding several babies: a switch to include them. */
  readonly hasIncludeSwitch: InputSignal<boolean> = input(false);

  protected includeInFeed(): void {
    this.entry().isIncluded().value.set(true);
  }
}
