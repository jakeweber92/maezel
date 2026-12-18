/** Everything the note form edits. */
export interface NoteFormModel {
  /** "2026-10-07T13:40" (local) from the Time picker. */
  happenedAt: string;
  text: string;
  /** One entry per child, in the same order as the form's children. */
  children: NoteChildModel[];
}

/** Whether the note is for this child (their checkbox). No child checked: the whole household. */
export interface NoteChildModel {
  childId: string;
  isIncluded: boolean;
}
