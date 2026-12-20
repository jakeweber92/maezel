import { Component, input, InputSignal } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { IonToggle } from '@ionic/angular/ion-toggle';
import { ChildColors } from '../../core/child-display';
import { Milk } from '../../core/models';
import { ChildRow } from '../../database/database-rows';
import { AmountPicker } from '../../shared/controls/amount-picker';
import { Choice, ChoiceChips } from '../../shared/controls/choice-chips';
import { FollowingDateTimePicker } from '../../shared/controls/following-date-time-picker';
import { BottleEntryModel } from './bottle-form.model';
import { IonCard } from '@ionic/angular/ion-card';
import { IonCardContent } from '@ionic/angular/ion-card-content';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';

/** One child's card in the bottle form. Every control binds to this child's slice of the form with [formField]. */
@Component({
  selector: 'app-bottle-child-card',
  imports: [
    FormField,
    IonToggle,
    ChoiceChips,
    AmountPicker,
    FollowingDateTimePicker,
    IonCard,
    IonCardContent,
    IonItem,
    IonLabel,
  ],
  templateUrl: './bottle-child-card.html',
  // The host is just a wrapper: its card is the grid item in ChildCardGrid.
  host: { class: 'contents' },
})
export class BottleChildCard {
  readonly child: InputSignal<ChildRow> = input.required<ChildRow>();
  readonly colors: InputSignal<ChildColors> = input.required<ChildColors>();
  /** This child's fields in the parent's Signal Form. */
  readonly entry: InputSignal<FieldTree<BottleEntryModel>> =
    input.required<FieldTree<BottleEntryModel>>();
  /** The form's Time, which this child's time follows until it's changed. */
  readonly sharedHappenedAt: InputSignal<string> = input.required<string>();
  /** Off for an only child, who is always included. */
  readonly hasIncludeSwitch: InputSignal<boolean> = input(true);

  protected readonly milkOptions: Choice<Milk>[] = [
    { id: 'formula', label: 'Formula' },
    { id: 'breast_milk', label: 'Breast milk' },
  ];

  protected includeInFeed(): void {
    this.entry().isIncluded().value.set(true);
  }
}
