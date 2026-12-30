import { CompositeTypes, Database, Enums } from '../database/database.types';

export type TableName = keyof Database['public']['Tables'];

export type Milk = Enums<'milk'>;

export type TimelineEntryKind = Enums<'timeline_entry_kind'>;

export type BottleToSave = CompositeTypes<'bottle_to_save'>;

export type BabyToSave = CompositeTypes<'baby_to_save'>;

export type DiaperContents = Enums<'diaper_contents'>;

/** A diaper change with pee in it (wet), and one with poop in it (dirty). */
export const PEE_CONTENTS: DiaperContents[] = ['pee', 'both'];
export const POOP_CONTENTS: DiaperContents[] = ['poop', 'both'];

export type DiaperChangeToSave = CompositeTypes<'diaper_change_to_save'>;

/** When something started and ended, in milliseconds; one still going never ends (Infinity). */
export interface TimeSpan {
  startMs: number;
  endMs: number;
}

/**
 * A baby's span of time to check against their other entries in the database, leaving out the
 * entries being edited.
 */
export interface OverlapCheck {
  childId: string;
  span: TimeSpan;
  excludedTimelineEntryIds: string[];
}

/** A saved bottle's values after an edit. */
export interface EditedBottle {
  timelineEntryId: string;
  happenedAt: string;
  milk: Milk;
  oz: number;
}

/** A saved diaper change's values after an edit. */
export interface EditedDiaperChange {
  timelineEntryId: string;
  happenedAt: string;
  contents: DiaperContents;
}

/** A saved sleep's times after an edit (a sleep still going ends at its Woke up). */
export interface EditedSleep {
  timelineEntryId: string;
  fellAsleepAt: string;
  wokeUpAt: string;
}

/** A finished breastfeed's start and length after an edit, and its paused time as saved. */
export interface EditedBreastfeed {
  timelineEntryId: string;
  startedAt: string;
  minutes: number;
  pausedSeconds: number;
}

export interface UnsavedBreastfeed {
  childId: string;
  unsavedStartedAt: string | null;
  unsavedMinutes: number;
}

export type ChildColorName = 'blue' | 'pink' | 'gold' | 'peach' | 'lavender';

export interface ChildNameAndColor {
  name: string;
  color: string;
}

export type Appearance = Enums<'appearance'>;

/** One baby's totals over a stretch of time: the last 24 hours on the cards. */
export interface BabyTotals {
  /** Bottles and breastfeeds started in it, counted together. */
  feedCount: number;
  bottleOz: number;
  breastfeedMinutes: number;
  peeCount: number;
  poopCount: number;
  /** Only the part of each sleep inside the stretch; a sleep still going counts up to now. */
  sleepMinutes: number;
}
