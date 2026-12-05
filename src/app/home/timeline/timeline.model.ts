import { DiaperContents, Milk, TimelineEntryKind } from '../../core/models';

/**
 * What every entry in the timeline ("Since you last checked" / "Earlier") has, whatever its kind.
 * Each kind of entry extends it and narrows `kind` to its own value, so checking `kind` (e.g. in
 * a switch) tells TypeScript which kind of row it is.
 */
export interface TimelineRowBase {
  /** "bottle", "breast", "diaper" or "note" (the database's timeline_entry_kind). */
  kind: TimelineEntryKind;
  id: string;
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

/** One entry in the timeline: exactly one of the kinds above. */
export type TimelineRow =
  NoteTimelineRow | BottleFeedTimelineRow | BreastfeedTimelineRow | DiaperChangeTimelineRow;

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
