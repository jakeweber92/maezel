import { computed, inject, Injectable, Signal } from '@angular/core';
import { BreastfeedService } from './breastfeed.service';
import { HouseholdService } from './household.service';
import { SleepService } from './sleep.service';
import { TimelineService } from './timeline.service';
import { TotalsService } from './totals.service';

/** What every feature service in the household has (TimelineService, BreastfeedService, ...). */
export interface HouseholdFeature {
  readonly isLoading: Signal<boolean>;
  readonly error: Signal<string | null>;
  /** Ends `isLoading` without loading anything while the household isn't loaded. */
  load(): Promise<void>;
  clear(): void;
  clearError(): void;
}

/**
 * The household and every feature in it, together: the one place that knows the load order
 * (the household first, since the features need its id, then every feature at once). Home loads
 * and clears through it; LiveSyncService reloads through it.
 */
@Injectable({ providedIn: 'root' })
export class HouseholdDataService {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  /** A new feature (pumping, ...) is a line here. */
  private readonly features: HouseholdFeature[] = [
    inject(TimelineService),
    inject(BreastfeedService),
    inject(SleepService),
    inject(TotalsService),
  ];

  readonly isLoading: Signal<boolean> = computed(
    () =>
      this.householdService.isLoading() ||
      this.features.some((feature: HouseholdFeature) => feature.isLoading()),
  );
  /** The household's error, or the first feature's. */
  readonly error: Signal<string | null> = computed(
    () =>
      this.householdService.error() ??
      this.features
        .map((feature: HouseholdFeature) => feature.error())
        .find((error: string | null) => error !== null) ??
      null,
  );

  async load(): Promise<void> {
    await this.householdService.load();
    await Promise.all(this.features.map((feature: HouseholdFeature) => feature.load()));
  }

  clear(): void {
    this.householdService.clear();
    for (const feature of this.features) feature.clear();
  }

  clearError(): void {
    this.householdService.clearError();
    for (const feature of this.features) feature.clearError();
  }
}
