import {
  Component,
  computed,
  inject,
  input,
  InputSignal,
  linkedSignal,
  output,
  OutputEmitterRef,
  Signal,
  untracked,
  WritableSignal,
} from '@angular/core';
import {
  FieldContext,
  FieldTree,
  form,
  FormField,
  FormRoot,
  PathKind,
  SchemaPathTree,
  validate,
} from '@angular/forms/signals';
import { IonCheckbox } from '@ionic/angular/ion-checkbox';
import { IonTextarea } from '@ionic/angular/ion-textarea';
import { HouseholdService } from '../../core/household.service';
import { TimelineService } from '../../core/timeline.service';
import { toDateTimeValue } from '../../core/time';
import { DateTimePicker } from '../../shared/controls/date-time-picker';
import { SaveBar } from '../../shared/save-bar/save-bar';
import { ChildRow, TimelineEntryRow } from '../../database/database-rows';
import { ADD_CONTENT, SheetContent } from '../add-sheet.model';
import { getEditedEntryIds } from '../edited-entries';
import { NoteChildModel, NoteFormModel } from './note-form.model';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { DeleteEntryButton } from '../delete-entry-button/delete-entry-button';
import { EditedEntryHistory } from '../edited-entry-history/edited-entry-history';

/**
 * A timestamped note with no feed. With several babies, a checkbox per baby says who it's for;
 * none checked, it's for the whole household. Opened on a timeline line, it shows that note to
 * edit.
 */
@Component({
  selector: 'app-note-form',
  imports: [
    DeleteEntryButton,
    EditedEntryHistory,
    DateTimePicker,
    FormField,
    FormRoot,
    IonCheckbox,
    IonTextarea,
    SaveBar,
    IonItem,
    IonLabel,
    IonList,
  ],
  templateUrl: './note-form.html',
})
export class NoteForm {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly timelineService: TimelineService = inject(TimelineService);
  /** The tabs (a new note), or a timeline line's note to edit. */
  readonly content: InputSignal<SheetContent> = input<SheetContent>(ADD_CONTENT);
  /** Emitted after a successful save (the sheet closes). */
  readonly saved: OutputEmitterRef<void> = output<void>();

  protected readonly isEditing: Signal<boolean> = computed(() => this.content().view === 'edit');
  // Built once when the form opens (the Add button is disabled until data has loaded).
  protected readonly children: ChildRow[] = this.householdService.children();
  protected readonly hasSeveralBabies: boolean = this.children.length > 1;

  /** The note's entries being edited, one per baby it's for (none when adding), as loaded now. */
  protected readonly editedNotes: Signal<TimelineEntryRow[]> = computed(() =>
    this.timelineService.getFinishedEntries(getEditedEntryIds(this.content())),
  );

  /**
   * The form's data. Signal Forms reads and writes this signal as the user edits. Made once, when
   * the form opens, so a reload of the saved note doesn't undo what's been changed.
   */
  private readonly model: WritableSignal<NoteFormModel> = linkedSignal(() =>
    untracked(() => this.createModel()),
  );

  /** The Signal Form over `model`: validation, plus what Save does (runs only when valid). */
  protected readonly noteForm: FieldTree<NoteFormModel> = form(
    this.model,
    (path: SchemaPathTree<NoteFormModel>) => {
      validate(path.text, ({ value }: FieldContext<string, PathKind.Child>) => {
        if (!value().trim()) return { kind: 'emptyNote', message: 'Write a note' };
        return null;
      });
    },
    { submission: { action: () => this.save() } },
  );

  private createModel(): NoteFormModel {
    const editedNotes: TimelineEntryRow[] = this.editedNotes();
    if (this.isEditing()) {
      return {
        happenedAt: toDateTimeValue(new Date(editedNotes[0].happened_at)),
        text: editedNotes[0].note ?? '',
        children: this.children.map((child: ChildRow): NoteChildModel => ({
          childId: child.id,
          isIncluded: editedNotes.some((note: TimelineEntryRow) => note.child_id === child.id),
        })),
      };
    }
    return {
      happenedAt: toDateTimeValue(new Date()),
      text: '',
      children: this.children.map((child: ChildRow): NoteChildModel => ({
        childId: child.id,
        isIncluded: false,
      })),
    };
  }

  private async save(): Promise<void> {
    const { happenedAt, text, children }: NoteFormModel = this.model();
    const childIds: string[] = children
      .filter((child: NoteChildModel) => child.isIncluded)
      .map((child: NoteChildModel) => child.childId);
    let isSaved: boolean;
    if (this.isEditing()) {
      isSaved = await this.timelineService.setNotes(
        this.editedNotes(),
        new Date(happenedAt),
        text,
        childIds,
      );
    } else {
      isSaved = await this.timelineService.saveNotes(new Date(happenedAt), text, childIds);
    }
    // On failure the sheet stays open and shows timelineService.error in a toast.
    if (isSaved) this.saved.emit();
  }
}
