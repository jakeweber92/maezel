import { Component, input, InputSignal } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { IonToggle } from '@ionic/angular/ion-toggle';
import { ChildColors } from '../../core/child-display';
import { DiaperContents } from '../../core/models';
import { ChildRow } from '../../database/database-rows';
import { Choice, ChoiceChips } from '../../shared/controls/choice-chips';
import { ChildDateTimePicker } from '../../shared/controls/child-date-time-picker';
import { DiaperChangeEntryModel } from './diaper-form.model';
import { IonCard } from '@ionic/angular/ion-card';
import { IonCardContent } from '@ionic/angular/ion-card-content';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';

/** One child's card in the diaper form. Every control binds to this child's slice of the form with [formField]. */
@Component({
  selector: 'app-diaper-child-card',
  imports: [
    FormField,
    IonToggle,
    ChoiceChips,
    ChildDateTimePicker,
    IonCard,
    IonCardContent,
    IonItem,
    IonLabel,
  ],
  templateUrl: './diaper-child-card.html',
  // The host is just a wrapper: its card is the grid item in ChildCardGrid.
  host: { class: 'contents' },
})
export class DiaperChildCard {
  readonly child: InputSignal<ChildRow> = input.required<ChildRow>();
  readonly colors: InputSignal<ChildColors> = input.required<ChildColors>();
  /** This child's fields in the parent's Signal Form. */
  readonly entry: InputSignal<FieldTree<DiaperChangeEntryModel>> =
    input.required<FieldTree<DiaperChangeEntryModel>>();
  /** The form's Time, which this child's time follows until it's changed. */
  readonly sharedHappenedAt: InputSignal<string> = input.required<string>();
  /** Off for an only child, who is always included. */
  readonly hasIncludeSwitch: InputSignal<boolean> = input(true);

  protected readonly contentsOptions: Choice<DiaperContents>[] = [
    { id: 'pee', label: 'Wet' },
    { id: 'poop', label: 'Dirty' },
    { id: 'both', label: 'Both' },
  ];

  protected includeInChange(): void {
    this.entry().isIncluded().value.set(true);
  }
}
