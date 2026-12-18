import { Component, inject, output, OutputEmitterRef, signal, WritableSignal } from '@angular/core';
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
import { ChildRow } from '../../database/database-rows';
import { NoteChildModel, NoteFormModel } from './note-form.model';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';

/**
 * A timestamped note with no feed. With several babies, a checkbox per baby says who it's for;
 * none checked, it's for the whole household.
 */
@Component({
  selector: 'app-note-form',
  imports: [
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
  /** Emitted after a successful save (the sheet closes). */
  readonly saved: OutputEmitterRef<void> = output<void>();

  // Built once when the form opens (the Add button is disabled until data has loaded).
  protected readonly children: ChildRow[] = this.householdService.children();
  protected readonly hasSeveralBabies: boolean = this.children.length > 1;

  /** The form's data. Signal Forms reads and writes this signal as the user edits. */
  private readonly model: WritableSignal<NoteFormModel> = signal<NoteFormModel>({
    happenedAt: toDateTimeValue(new Date()),
    text: '',
    children: this.children.map((child: ChildRow): NoteChildModel => ({
      childId: child.id,
      isIncluded: false,
    })),
  });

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

  private async save(): Promise<void> {
    const { happenedAt, text, children }: NoteFormModel = this.model();
    const childIds: string[] = children
      .filter((child: NoteChildModel) => child.isIncluded)
      .map((child: NoteChildModel) => child.childId);
    // On failure the sheet stays open and shows timelineService.error in a toast.
    if (await this.timelineService.saveNotes(new Date(happenedAt), text, childIds)) {
      this.saved.emit();
    }
  }
}
