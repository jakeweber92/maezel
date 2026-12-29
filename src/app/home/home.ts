import {
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  Signal,
  signal,
  WritableSignal,
} from '@angular/core';
import { AddSheet } from '../add-sheet/add-sheet';
import { AccountSettingsService } from '../core/account-settings.service';
import { ADD_CONTENT, SheetContent, SheetMode } from '../add-sheet/add-sheet.model';
import { BreastfeedService } from '../core/breastfeed.service';
import { ClockService } from '../core/clock.service';
import { HouseholdService } from '../core/household.service';
import { SleepService } from '../core/sleep.service';
import { formatStopwatch, formatTimeSince } from '../core/time';
import { ChildRow, RunningBreastfeedRow, SleepEntryRow } from '../database/database-rows';
import { TimelineService } from '../core/timeline.service';
import { HouseholdDataService } from '../core/household-data.service';
import { LiveSyncService } from '../database/live-sync.service';
import { BabyCards } from './baby-cards/baby-cards';
import { Profile } from '../profile/profile';
import { RunningBanner } from './running-banner/running-banner';
import { IonButton } from '@ionic/angular/ion-button';
import { IonButtons } from '@ionic/angular/ion-buttons';
import { IonContent } from '@ionic/angular/ion-content';
import { IonFooter } from '@ionic/angular/ion-footer';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonIcon } from '@ionic/angular/ion-icon';
import { IonRefresher } from '@ionic/angular/ion-refresher';
import { IonRefresherContent } from '@ionic/angular/ion-refresher-content';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToast } from '@ionic/angular/ion-toast';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { RefresherCustomEvent, ToastButton } from '@ionic/core/components';
import { personCircleOutline } from 'ionicons/icons';
import { Timeline } from './timeline/timeline';

/**
 * The home page: lays out the running banners (Breastfeeding, Sleeping), the baby cards, the
 * timeline, the Add sheet and the Profile (opened from the header).
 * It loads the household and feeds, starts live sync, and when it goes away (sign-out, here or
 * from another device) stops live sync and clears the state, since those services are global.
 */
@Component({
  selector: 'app-home',
  imports: [
    AddSheet,
    BabyCards,
    Profile,
    RunningBanner,
    Timeline,
    IonButton,
    IonButtons,
    IonContent,
    IonFooter,
    IonHeader,
    IonIcon,
    IonRefresher,
    IonRefresherContent,
    IonTitle,
    IonToast,
    IonToolbar,
  ],
  templateUrl: './home.html',
  host: { class: 'ion-page' },
})
export class Home implements OnInit, OnDestroy {
  private readonly householdDataService: HouseholdDataService = inject(HouseholdDataService);
  private readonly timelineService: TimelineService = inject(TimelineService);
  private readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly breastfeedService: BreastfeedService = inject(BreastfeedService);
  private readonly sleepService: SleepService = inject(SleepService);
  private readonly clock: ClockService = inject(ClockService);
  private readonly accountSettingsService: AccountSettingsService = inject(AccountSettingsService);
  private readonly liveSync: LiveSyncService = inject(LiveSyncService);

  protected readonly isAddSheetOpen: WritableSignal<boolean> = signal(false);
  protected readonly addSheetMode: WritableSignal<SheetMode> = signal<SheetMode>('bottle');
  protected readonly addSheetContent: WritableSignal<SheetContent> =
    signal<SheetContent>(ADD_CONTENT);
  protected readonly isProfileOpen: WritableSignal<boolean> = signal(false);
  /** The header's Profile button icon (Ionicons' person-circle-outline). */
  protected readonly profileIcon: string = personCircleOutline;
  protected readonly isLoading: Signal<boolean> = this.householdDataService.isLoading;
  /** The household's or the settings' error, shown in a toast (above the add sheet and the Profile). */
  protected readonly pageError: Signal<string | null> = computed(
    () => this.householdDataService.error() ?? this.accountSettingsService.error(),
  );

  protected readonly errorToastButtons: ToastButton[] = [{ text: 'OK', role: 'cancel' }];

  /** The Breastfeeding banner's lines: "Baby A 12:03 ●" per baby feeding (● while counting). */
  protected readonly breastfeedingLines: Signal<string[]> = computed(() => {
    const nowMs: number = this.clock.nowMs();
    return this.householdService
      .children()
      .filter(
        (child: ChildRow) => this.breastfeedService.getRunningBreastfeedForChild(child.id) !== null,
      )
      .map((child: ChildRow) => {
        const runningDot: string = this.breastfeedService.isStopwatchCountingForChild(child.id)
          ? ' ●'
          : '';
        const elapsed: string = formatStopwatch(
          this.breastfeedService.getStopwatchMsForChild(child.id, nowMs),
        );
        return `${child.name} ${elapsed}${runningDot}`;
      });
  });

  /** The Sleeping banner's lines: "Baby B 1h 31m" per baby asleep. */
  protected readonly sleepingLines: Signal<string[]> = computed(() => {
    const nowMs: number = this.clock.nowMs();
    return this.householdService.children().flatMap((child: ChildRow) => {
      const runningSleep: SleepEntryRow | null = this.sleepService.getRunningSleepForChild(
        child.id,
      );
      return runningSleep
        ? [`${child.name} ${formatTimeSince(runningSleep.happened_at, nowMs)}`]
        : [];
    });
  });

  ngOnInit(): void {
    void this.householdDataService.load();
    void this.accountSettingsService.load();
    this.liveSync.start();
  }

  ngOnDestroy(): void {
    this.liveSync.stop();
    this.householdDataService.clear();
    this.accountSettingsService.clear();
  }

  /**
   * Pull to refresh: loads everything again (the timeline from its newest page), then hides the
   * spinner.
   */
  protected async reload(event: RefresherCustomEvent): Promise<void> {
    this.timelineService.clearOlderPages();
    await this.householdDataService.load();
    await event.target.complete();
  }

  /** The error toast was dismissed (OK, or it timed out). */
  protected clearPageError(): void {
    this.householdDataService.clearError();
    this.accountSettingsService.clearError();
  }

  protected openAddSheet(): void {
    this.addSheetContent.set(ADD_CONTENT);
    this.isAddSheetOpen.set(true);
  }

  /** A timeline line was tapped, or a running banner: the sheet opens on those entries. */
  protected openEditSheet(content: SheetContent): void {
    this.addSheetContent.set(content);
    this.isAddSheetOpen.set(true);
  }

  /** The Breastfeeding banner, or a Start on the Breast tab: every feed going now. */
  protected editRunningBreastfeeds(): void {
    this.openEditSheet({
      view: 'edit',
      kind: 'breast',
      entryIds: this.breastfeedService
        .runningBreastfeeds()
        .map((runningBreastfeed: RunningBreastfeedRow) => runningBreastfeed.id),
    });
  }

  /** The Sleeping banner: every sleep going now. */
  protected editRunningSleeps(): void {
    this.openEditSheet({
      view: 'edit',
      kind: 'sleep',
      entryIds: this.sleepService
        .runningSleeps()
        .map((runningSleep: SleepEntryRow) => runningSleep.id),
    });
  }
}
