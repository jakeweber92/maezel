import { DiaperContents, Milk, TimelineEntryKind } from '../../core/models';
import { TimelineEntryRow } from '../../database/database-rows';

/**
 * What every line in the timeline ("Since you last checked" / "Earlier") has, whatever its kind.
 * Each kind of line extends it and narrows `kind` to its own value, so checking `kind` (e.g. in a
 * switch) tells TypeScript which kind of line it is. Babies' entries of the same kind in the same
 * minute share one line (e.g. both bottles, or both falling asleep), one item per baby.
 */
export interface TimelineRowBase {
  /** "bottle", "breast", "diaper", "note" or "sleep" (the database's timeline_entry_kind). */
  kind: TimelineEntryKind;
  /** Unique per line: its first entry's id, or `${id}-woke-up` for a wake-up line. */
  key: string;
  /** When it happened, in milliseconds (the newest of its entries). */
  happenedAtMs: number;
  /** "2:40 PM" */
  timeText: string;
  /** "Today", "Yesterday" or "Thursday, Nov 26": the calendar day the line is grouped under. */
  dayText: string;
  /** Any of its entries happened or was logged after this device last looked. */
  isNew: boolean;
  /** Display names of the parents who logged it, if known ("Parent A", or "Parent A, Parent B"). */
  loggedBy: string | null;
  /** "~2 hours": the time since the line above it, also across midnight; none when it's under an hour. */
  gapAboveText: string | null;
  /** One per baby, in household order: whether they were asleep just after and just before this line. */
  sleepLanes: SleepLane[];
}

/** A note: one entry, for some of the babies or (none) the whole household. */
export interface NoteTimelineRow extends TimelineRowBase {
  kind: 'note';
  /** The entry's id, which delete uses. */
  id: string;
  note: string;
  babies: TimelineBaby[];
}

/** Bottles, one per baby. */
export interface BottleFeedTimelineRow extends TimelineRowBase {
  kind: 'bottle';
  babies: BottleFeedTimelineBaby[];
}

export interface BottleFeedTimelineBaby {
  /** The baby's entry id, which delete uses. */
  id: string;
  baby: TimelineBaby;
  oz: number;
  milk: Milk;
}

/** Breastfeeds, one per baby. */
export interface BreastfeedTimelineRow extends TimelineRowBase {
  kind: 'breast';
  babies: BreastfeedTimelineBaby[];
}

export interface BreastfeedTimelineBaby {
  id: string;
  baby: TimelineBaby;
  minutes: number;
}

/** Diaper changes, one per baby. */
export interface DiaperChangeTimelineRow extends TimelineRowBase {
  kind: 'diaper';
  babies: DiaperChangeTimelineBaby[];
}

export interface DiaperChangeTimelineBaby {
  id: string;
  baby: TimelineBaby;
  contents: DiaperContents;
}

/** Babies falling asleep, or (once their sleeps have ended) waking up. */
export interface SleepTimelineRow extends TimelineRowBase {
  kind: 'sleep';
  isWakeUp: boolean;
  babies: SleepTimelineBaby[];
}

export interface SleepTimelineBaby {
  id: string;
  baby: TimelineBaby;
  fellAsleepAtMs: number;
  /** Null while they're still asleep. */
  wokeUpAtMs: number | null;
}

/** One line in the timeline: exactly one of the kinds above. */
export type TimelineRow =
  | NoteTimelineRow
  | BottleFeedTimelineRow
  | BreastfeedTimelineRow
  | DiaperChangeTimelineRow
  | SleepTimelineRow;

/**
 * A piece of a line's text: "Baby A · Baby B: 3 oz formula" when their details match, or one piece
 * per baby ("Baby A: 3 oz formula", "Baby B: 3.5 oz formula") when they don't.
 */
export interface BabiesText {
  babies: TimelineBaby[];
  /** Empty for just the names (a note's babies). */
  text: string;
}

/** One baby's piece of a line's text, before matching pieces are put together (getBabiesTexts). */
export interface BabyText {
  baby: TimelineBaby;
  text: string;
}

/** One baby's thin column beside the rail, filled in their color while they're asleep. */
export interface SleepLane {
  color: string;
  /** Asleep from this line up to the line above (the top half of the line, newest first). */
  isAsleepAbove: boolean;
  /** Asleep from the line below up to this one (the bottom half). */
  isAsleepBelow: boolean;
}

/** The baby an entry is for, as the timeline shows them. */
export interface TimelineBaby {
  name: string;
  /** CSS color value for the baby. */
  color: string;
}

/** One calendar day of timeline entries, newest first, under a day heading. */
export interface TimelineDay {
  /** "Thursday, Nov 26" */
  dayText: string;
  rows: TimelineRow[];
}

/**
 * One entry's line before same-minute lines are combined: an entry, or for a sleep that has ended,
 * its wake-up (at `happenedAt`, the time it ended).
 */
export interface EntryLine {
  entry: TimelineEntryRow;
  isWakeUp: boolean;
  happenedAt: string;
}
