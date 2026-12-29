import { Component, computed, input, InputSignal, model, ModelSignal, Signal } from '@angular/core';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonSegment } from '@ionic/angular/ion-segment';
import { IonSegmentButton } from '@ionic/angular/ion-segment-button';
import { SegmentChangeEventDetail } from '@ionic/core/components';

export interface Tab<T> {
  id: T;
  label: string;
}

/**
 * Switches between tabs within a screen (e.g. Bottle | Breast | Note), drawn by Ionic's
 * ion-segment: pill segments on iPhones, underlined tabs on Android. For which view shows, not for
 * a value to save (that's ChoiceChips, a form control). Use [(selected)]. With isPillShaped, it's
 * the pill segments on every phone (e.g. the sheet's tabs within a tab).
 */
@Component({
  selector: 'app-tab-switcher',
  imports: [IonLabel, IonSegment, IonSegmentButton],
  template: `
    <!-- Android's tabs are at least 90px wide with wide padding, which cut the add sheet's five
         labels short beside its ×: these shrink to fit, with a little padding. -->
    <ion-segment [mode]="mode()" [value]="selected()" (ionChange)="select($event)">
      @for (tab of tabs(); track tab.id) {
        <ion-segment-button
          class="min-w-0 [--padding-end:0.25rem] [--padding-start:0.25rem]"
          [value]="tab.id"
        >
          <ion-label>{{ tab.label }}</ion-label>
        </ion-segment-button>
      }
    </ion-segment>
  `,
  // Full width everywhere (in a toolbar's row, it would otherwise shrink to its labels). Any room
  // around it is the caller's (a toolbar's own, or Ionic's padding classes).
  host: { class: 'block w-full' },
})
export class TabSwitcher<T extends string | number> {
  /** The id of the tab showing. */
  readonly selected: ModelSignal<T> = model.required<T>();
  readonly tabs: InputSignal<Tab<T>[]> = input.required<Tab<T>[]>();
  readonly isPillShaped: InputSignal<boolean> = input(false);

  /** Ionic's iPhone look is the pills; otherwise each phone's own look. */
  protected readonly mode: Signal<'ios' | undefined> = computed(() =>
    getSegmentMode(this.isPillShaped()),
  );

  /** Ionic reports the tapped tab's value; map it back to that tab's id. */
  protected select(event: CustomEvent<SegmentChangeEventDetail>): void {
    const tapped: Tab<T> | undefined = this.tabs().find(
      (tab: Tab<T>) => tab.id === event.detail.value,
    );
    if (tapped) this.selected.set(tapped.id);
  }
}

function getSegmentMode(isPillShaped: boolean): 'ios' | undefined {
  if (isPillShaped) return 'ios';
  return undefined;
}
