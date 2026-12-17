import { Component, input, InputSignal } from '@angular/core';
import { BabiesText, BabyText } from './timeline.model';

/**
 * A line's babies and what they had: "Baby A · Baby B: 3 oz formula" when it matches, or
 * "Baby A: 3 oz formula · Baby B: 3.5 oz formula" when it doesn't. Each name is in its baby's color.
 */
@Component({
  selector: 'app-babies-line-text',
  // " · " keeps its spaces: Angular only drops text that's all spaces.
  template: `
    @for (babiesText of babiesTexts(); track $index; let isFirstText = $first) {
      @if (!isFirstText) {
        <span> · </span>
      }
      <span>
        @for (baby of babiesText.babies; track $index; let isFirstBaby = $first) {
          @if (!isFirstBaby) {
            <span> · </span>
          }
          <span class="font-medium text-child" [style.--c]="baby.color">{{ baby.name }}</span>
        }
        @if (babiesText.text) {
          <span>: {{ babiesText.text }}</span>
        }
      </span>
    }
  `,
})
export class BabiesLineText {
  readonly babiesTexts: InputSignal<BabiesText[]> = input.required<BabiesText[]>();
}

/** One piece naming every baby when their texts match, otherwise a piece per baby. */
export function getBabiesTexts(babyTexts: BabyText[]): BabiesText[] {
  const isSameForAll: boolean = babyTexts.every(
    (babyText: BabyText) => babyText.text === babyTexts[0].text,
  );
  if (isSameForAll && babyTexts.length > 0) {
    return [
      { babies: babyTexts.map((babyText: BabyText) => babyText.baby), text: babyTexts[0].text },
    ];
  }
  return babyTexts.map((babyText: BabyText): BabiesText => ({
    babies: [babyText.baby],
    text: babyText.text,
  }));
}
