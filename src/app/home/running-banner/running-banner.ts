import { Component, computed, inject, output, OutputEmitterRef, Signal } from '@angular/core';
import { ClockService } from '../../core/clock.service';
import { BreastfeedService } from '../../core/breastfeed.service';
import { HouseholdService } from '../../core/household.service';
import { formatStopwatch } from '../../core/time';
import { ChildRow } from '../../database/database-rows';
import { IonCard } from '@ionic/angular/ion-card';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';

/** "Breastfeeding" banner shown while a breastfeed is running: one line per child with a running or paused breastfeed, e.g. "Baby A 12:03 ●". */
@Component({
  selector: 'app-running-banner',
  imports: [IonCard, IonItem, IonLabel],
  // Ionic's card in the app's primary color, holding one tappable row: the title on the left and
  // each child's time on the right (the row's end slot). mx-4! lines it up with the cards and
  // lists below ("!" because Ionic's card margin isn't in a cascade layer).
  template: `
    <ion-card color="primary" class="mx-4!">
      <ion-item
        color="primary"
        lines="none"
        [button]="true"
        [detail]="false"
        (click)="opened.emit()"
      >
        <ion-label>
          <h2>Breastfeeding</h2>
          <p>Tap to open</p>
        </ion-label>
        <ion-label slot="end" class="text-end">
          @for (line of lines(); track $index) {
            <h2>{{ line }}</h2>
          }
        </ion-label>
      </ion-item>
    </ion-card>
  `,
})
export class RunningBanner {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly breastfeedService: BreastfeedService = inject(BreastfeedService);
  private readonly clock: ClockService = inject(ClockService);
  /** Emitted when the banner is tapped (opens the stopwatches). */
  readonly opened: OutputEmitterRef<void> = output<void>();

  protected readonly lines: Signal<string[]> = computed(() => {
    const nowMs: number = this.clock.nowMs();
    const feedingChildren: ChildRow[] = this.householdService
      .children()
      .filter(
        (child: ChildRow) => this.breastfeedService.getRunningBreastfeedForChild(child.id) !== null,
      );
    return feedingChildren.map((child: ChildRow) => {
      const runningDot: string = this.breastfeedService.isStopwatchCountingForChild(child.id)
        ? ' ●'
        : '';
      const elapsed: string = formatStopwatch(
        this.breastfeedService.getStopwatchMsForChild(child.id, nowMs),
      );
      return `${child.name} ${elapsed}${runningDot}`;
    });
  });
}
