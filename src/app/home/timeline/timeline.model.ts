import { DiaperContents, Milk, TimelineEntryKind } from '../../core/models';

/**
 * What every entry in the timeline ("Since you last checked" / "Earlier") has, whatever its kind.
 * Each kind of entry extends it and narrows `kind` to its own value, so checking `kind` (e.g. in
 * a switch) tells TypeScript which kind of row it is.
 */
export interface TimelineRowBase {
  /** "bottle", "breast", "diaper", "note" or "sleep" (the database's timeline_entry_kind). */
  kind: TimelineEntryKind;
  /** The entry's id, which delete uses. A sleep's two lines share it. */
  id: string;
  /** Unique per line: the entry's id, or `${id}-woke-up` for a sleep's wake-up line. */
  key: string;
  /** When it happened, in milliseconds. */
  happenedAtMs: number;
  /** "2:40 PM" */
  timeText: string;
  /** "Today", "Yesterday" or "Thursday, Nov 26": the calendar day the entry is grouped under. */
  dayText: string;
  /** Happened or was logged after this device last looked. */
  isNew: boolean;
  note: string | null;
  /** Display name of the parent who logged it, if known. */
  loggedBy: string | null;
  /** "~2 hours": the time since the entry above it, also across midnight; none when it's under an hour. */
  gapAboveText: string | null;
  /** One per baby, in household order: whether they were asleep just after and just before this line. */
  sleepLanes: SleepLane[];
}

/** A note on its own, with no baby. Its note is its whole text, so it always has one. */
export interface NoteTimelineRow extends TimelineRowBase {
  kind: 'note';
  note: string;
}

/** One baby's bottle. */
export interface BottleFeedTimelineRow extends TimelineRowBase {
  kind: 'bottle';
  baby: TimelineBaby;
  oz: number;
  milk: Milk;
}

/** One baby's breastfeed. */
export interface BreastfeedTimelineRow extends TimelineRowBase {
  kind: 'breast';
  baby: TimelineBaby;
  minutes: number;
}

/** One baby's diaper change. */
export interface DiaperChangeTimelineRow extends TimelineRowBase {
  kind: 'diaper';
  baby: TimelineBaby;
  contents: DiaperContents;
}

/** One line of a baby's sleep: when they fell asleep, or (once it has ended) when they woke up. */
export interface SleepTimelineRow extends TimelineRowBase {
  kind: 'sleep';
  baby: TimelineBaby;
  isWakeUp: boolean;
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
