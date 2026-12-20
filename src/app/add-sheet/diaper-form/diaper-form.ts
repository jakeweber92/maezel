import {
  Component,
  computed,
  inject,
  output,
  OutputEmitterRef,
  Signal,
  signal,
  WritableSignal,
} from '@angular/core';
import {
  applyEach,
  FieldContext,
  FieldTree,
  form,
  FormField,
  FormRoot,
  PathKind,
  SchemaPathTree,
  validate,
} from '@angular/forms/signals';
import { TimelineService } from '../../core/timeline.service';
import { HouseholdService } from '../../core/household.service';
import { getChildColors } from '../../core/child-display';
import { toDateTimeValue } from '../../core/time';
import { DiaperChangeToSave } from '../../core/models';
import { ChildRow } from '../../database/database-rows';
import { ChildCardGrid } from '../../shared/child-card-grid/child-card-grid';
import { DateTimePicker } from '../../shared/controls/date-time-picker';
import { getChildTime } from '../../shared/controls/child-date-time-picker';
import { DiaperChildCard } from './diaper-child-card';
import { SaveBar } from '../../shared/save-bar/save-bar';
import { DiaperChangeEntryModel, DiaperFormModel } from './diaper-form.model';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';

/**
 * Diaper: every child side by side, one shared time that each child follows unless theirs is
 * changed. Each child starts off, and is turned on with their switch or by changing their time or
 * picking what was in it (an only child starts on, with no switch). Each included child is saved as
 * their own entry.
 */
@Component({
  selector: 'app-diaper-form',
  imports: [
    ChildCardGrid,
    DateTimePicker,
    DiaperChildCard,
    FormField,
    FormRoot,
    SaveBar,
    IonItem,
    IonLabel,
    IonList,
  ],
  templateUrl: './diaper-form.html',
})
export class DiaperForm {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly timelineService: TimelineService = inject(TimelineService);
  /** Emitted after a successful save (the sheet closes). */
  readonly saved: OutputEmitterRef<void> = output<void>();

  protected readonly getChildColors: typeof getChildColors = getChildColors;
  // Built once when the form opens (the Add button is disabled until data has loaded).
  protected readonly children: ChildRow[] = this.householdService.children();
  protected readonly hasSeveralBabies: boolean = this.children.length > 1;

  /** The form's data. Signal Forms reads and writes this signal as the user edits. */
  private readonly model: WritableSignal<DiaperFormModel> = signal<DiaperFormModel>({
    happenedAt: toDateTimeValue(new Date()),
    children: this.children.map((child: ChildRow): DiaperChangeEntryModel => ({
      childId: child.id,
      isIncluded: !this.hasSeveralBabies,
      contents: null,
      happenedAt: null,
    })),
  });

  /** The Signal Form over `model`: validation, plus what Save does (runs only when valid). */
  protected readonly diaperForm: FieldTree<DiaperFormModel> = form(
    this.model,
    (path: SchemaPathTree<DiaperFormModel>) => {
      applyEach(path.children, (entry: SchemaPathTree<DiaperChangeEntryModel, PathKind.Item>) => {
        validate(entry, ({ value }: FieldContext<DiaperChangeEntryModel, PathKind.Item>) => {
          if (value().isIncluded && value().contents === null) {
            return { kind: 'noContents', message: 'Pick Wet, Dirty or Both' };
          }
          return null;
        });
      });
      validate(
        path.children,
        ({ value }: FieldContext<DiaperChangeEntryModel[], PathKind.Child>) => {
          if (!value().some((entry: DiaperChangeEntryModel) => entry.isIncluded)) {
            return { kind: 'noChildIncluded', message: 'Include at least one baby' };
          }
          return null;
        },
      );
    },
    { submission: { action: () => this.save() } },
  );

  protected readonly saveBlockedMessage: Signal<string | null> = computed(
    () => this.diaperForm().errorSummary()[0]?.message ?? null,
  );

  private async save(): Promise<void> {
    const { happenedAt, children }: DiaperFormModel = this.model();
    const diaperChanges: DiaperChangeToSave[] = [];
    for (const entry of children) {
      if (entry.isIncluded && entry.contents) {
        diaperChanges.push({
          child_id: entry.childId,
          contents: entry.contents,
          happened_at: new Date(getChildTime(entry.happenedAt, happenedAt)).toISOString(),
        });
      }
    }
    // On failure the sheet stays open and shows timelineService.error in a toast.
    if (await this.timelineService.saveDiaperChanges(diaperChanges)) this.saved.emit();
  }
}
