import { Component, computed, input, InputSignal, Signal } from '@angular/core';

/**
 * Lays out one card per child: side by side for 2 or 3, two by two for 4, full width for 1.
 * Put the cards (Ionic's ion-card) inside the tag. Two changes to Ionic's card spacing, so the cards
 * line up with the rest of the screen, get as much width as possible and waste no height:
 * - no card margin: the grid's gap and padding space the cards instead.
 * - no top padding on the card content: the name row above it already gives room.
 * Three across also narrows the cards' side padding and their titles, so the contents fit a phone.
 * `!` because Ionic's own card styles aren't in a cascade layer, so they beat a plain utility.
 */
@Component({
  selector: 'app-child-card-grid',
  template: `
    <div class="grid px-4 [&_ion-card]:m-0! [&_ion-card-content]:pt-0!" [class]="layoutClasses()">
      <ng-content />
    </div>
  `,
  host: { class: 'block' },
})
export class ChildCardGrid {
  /** How many child cards are inside. */
  readonly count: InputSignal<number> = input.required<number>();

  protected readonly layoutClasses: Signal<string> = computed(() => {
    if (this.count() === 2 || this.count() === 4) {
      return 'grid-cols-2 gap-3';
    }
    if (this.count() === 3) {
      return (
        'grid-cols-3 gap-2 [&_ion-card-header]:px-3! [&_ion-card-content]:px-2! ' +
        '[&_ion-card-title]:text-xl! [&_ion-item]:[--padding-start:0.5rem] ' +
        '[&_ion-item]:[--inner-padding-end:0.25rem]'
      );
    }
    return 'gap-3';
  });
}
