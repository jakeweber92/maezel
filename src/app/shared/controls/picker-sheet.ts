import { Component, input, InputSignal, output, OutputEmitterRef } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { IonModal } from '@ionic/angular/ion-modal';

/**
 * The sheet every picker slides up in (Ionic's ion-modal as a bottom sheet): Cancel, the title and
 * Done across the top, and the picker (whatever is placed inside the tag) below. As tall as its
 * content. Cancel, a swipe down or a tap outside emits `cancelled`; Done emits `done`.
 */
@Component({
  selector: 'app-picker-sheet',
  imports: [IonModal, IonButton],
  template: `
    <!-- --height is Ionic's variable for a sheet's height: as tall as the header and the picker. -->
    <ion-modal
      class="[--height:auto]"
      [isOpen]="isOpen()"
      [initialBreakpoint]="1"
      [breakpoints]="[0, 1]"
      (didDismiss)="cancelled.emit()"
    >
      <ng-template>
        <div class="flex items-center justify-between px-4 pt-2">
          <ion-button fill="clear" (click)="cancelled.emit()">Cancel</ion-button>
          <strong>{{ title() }}</strong>
          <ion-button fill="clear" (click)="done.emit()">Done</ion-button>
        </div>
        <div class="pb-[env(safe-area-inset-bottom)]">
          <ng-content />
        </div>
      </ng-template>
    </ion-modal>
  `,
})
export class PickerSheet {
  /** Shown between Cancel and Done (e.g. "How long"). */
  readonly title: InputSignal<string> = input.required<string>();
  /** Whether the sheet is up (default: up, for a picker shown with @if). */
  readonly isOpen: InputSignal<boolean> = input(true);
  readonly done: OutputEmitterRef<void> = output<void>();
  readonly cancelled: OutputEmitterRef<void> = output<void>();
}
