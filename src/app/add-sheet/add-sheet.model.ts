import { BreastfeedService } from '../core/breastfeed.service';
import { TimelineEntryKind } from '../core/models';
import { RunningBreastfeedRow, SleepEntryRow } from '../database/database-rows';
import { SleepService } from '../core/sleep.service';

/** Which tab of the add sheet is showing. */
export type SheetMode = 'bottle' | 'breast' | 'diaper' | 'sleep' | 'note';

/**
 * What the sheet shows: the tabs, to add something new; or entries to edit, from a timeline line
 * or a running banner (the feeds or sleeps going on now).
 */
export type SheetContent =
  { view: 'add' } | { view: 'edit'; kind: TimelineEntryKind; entryIds: string[] };

export const ADD_CONTENT: SheetContent = { view: 'add' };

/** The Breastfeeding banner, or a Start on the Breast tab: every feed going now. */
export function getRunningBreastfeedsContent(breastfeedService: BreastfeedService): SheetContent {
  return {
    view: 'edit',
    kind: 'breast',
    entryIds: breastfeedService
      .runningBreastfeeds()
      .map((runningBreastfeed: RunningBreastfeedRow) => runningBreastfeed.id),
  };
}

/** The Sleeping banner: every sleep going now. */
export function getRunningSleepsContent(sleepService: SleepService): SheetContent {
  return {
    view: 'edit',
    kind: 'sleep',
    entryIds: sleepService.runningSleeps().map((runningSleep: SleepEntryRow) => runningSleep.id),
  };
}
