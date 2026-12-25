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
