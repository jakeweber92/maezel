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
import { IonTextarea } from '@ionic/angular/ion-textarea';
import { TimelineService } from '../../core/timeline.service';
import { toDateTimeValue } from '../../core/time';
import { DateTimePicker } from '../../shared/controls/date-time-picker';
import { SaveBar } from '../../shared/save-bar/save-bar';
import { NoteFormModel } from './note-form.model';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';

/** Note only: a timestamped note with no feed. */
@Component({
  selector: 'app-note-form',
  imports: [DateTimePicker, FormField, FormRoot, IonTextarea, SaveBar, IonItem, IonLabel, IonList],
  templateUrl: './note-form.html',
})
export class NoteForm {
  private readonly timelineService: TimelineService = inject(TimelineService);
  /** Emitted after a successful save (the sheet closes). */
  readonly saved: OutputEmitterRef<void> = output<void>();

  /** The form's data. Signal Forms reads and writes this signal as the user edits. */
  private readonly model: WritableSignal<NoteFormModel> = signal<NoteFormModel>({
    happenedAt: toDateTimeValue(new Date()),
    text: '',
  });

  /** The Signal Form over `model`: validation, plus what Save does (runs only when valid). */
  protected readonly noteForm: FieldTree<NoteFormModel> = form(
    this.model,
    (path: SchemaPathTree<NoteFormModel>) => {
      validate(path.text, ({ value }: FieldContext<string, PathKind.Child>) =>
        value().trim() ? null : { kind: 'emptyNote', message: 'Write a note' },
      );
    },
    { submission: { action: () => this.save() } },
  );

  private async save(): Promise<void> {
    const { happenedAt, text }: NoteFormModel = this.model();
    // On failure the sheet stays open and shows timelineService.error in a toast.
    if (await this.timelineService.saveNote(new Date(happenedAt), text)) this.saved.emit();
  }
}
