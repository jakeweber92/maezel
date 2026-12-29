import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  InputSignal,
  model,
  ModelSignal,
  output,
  OutputEmitterRef,
  Signal,
  signal,
  viewChild,
  WritableSignal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, Subscriber, switchMap } from 'rxjs';
import { BottleForm } from './bottle-form/bottle-form';
import { BreastTimerForm } from './breast-timer-form/breast-timer-form';
import { DiaperForm } from './diaper-form/diaper-form';
import { NoteForm } from './note-form/note-form';
import { SleepForm } from './sleep-form/sleep-form';
import { Tab, TabSwitcher } from '../shared/controls/tab-switcher';
import { IonButton } from '@ionic/angular/ion-button';
import { IonButtons } from '@ionic/angular/ion-buttons';
import { IonContent } from '@ionic/angular/ion-content';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonIcon } from '@ionic/angular/ion-icon';
import { IonModal } from '@ionic/angular/ion-modal';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { closeOutline } from 'ionicons/icons';
import { TimelineEntryKind } from '../core/models';
import { BreastfeedService } from '../core/breastfeed.service';
import {
  ADD_CONTENT,
  getRunningBreastfeedsContent,
  SheetContent,
  SheetMode,
} from './add-sheet.model';

const EDIT_TITLE: Record<TimelineEntryKind, string> = {
  bottle: 'Edit bottle',
  breast: 'Edit breastfeed',
  diaper: 'Edit diaper',
  sleep: 'Edit sleep',
  note: 'Edit note',
};

/** The sheet is at most this much of the screen's height; a taller tab scrolls inside it. */
const MAX_SHEET_SCREEN_FRACTION: number = 0.94;

/**
 * The add sheet (Ionic's ion-modal as a bottom sheet): the Bottle | Breast | Diaper | Sleep | Note tabs and a ×
 * (close) across the top, and the tab's form below. Swipe down to close it too. As tall as the
 * tallest tab, so switching tabs doesn't change its height; each tab keeps what was entered until
 * the sheet closes. Once a tab is too tall for the screen (e.g. four babies), the sheet is full
 * height and each tab scrolls only as far as its own content.
 * Opened on a timeline line or a running banner, it shows just that form, to edit, under a title.
 */
@Component({
  selector: 'app-add-sheet',
  imports: [
    BottleForm,
    BreastTimerForm,
    DiaperForm,
    NoteForm,
    SleepForm,
    TabSwitcher,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonModal,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './add-sheet.html',
})
export class AddSheet {
  private readonly breastfeedService: BreastfeedService = inject(BreastfeedService);

  /** Whether the sheet is up. */
  readonly isOpen: InputSignal<boolean> = input.required<boolean>();
  /** Which tab is showing; two-way bound with Home so the banner can open the Breast tab. */
  readonly mode: ModelSignal<SheetMode> = model<SheetMode>('bottle');
  /** The tabs, or entries to edit; a Start on the Breast tab moves it on to editing the feeds going. */
  readonly content: ModelSignal<SheetContent> = model<SheetContent>(ADD_CONTENT);
  /** Emitted on Close, a swipe down, Escape, a backdrop tap, after any form saves, or after Discard on the Timer. */
  readonly closed: OutputEmitterRef<void> = output<void>();
  protected readonly closeIcon: string = closeOutline;
  /** Whether the tallest tab didn't fit, so the sheet is at its full height and scrolls. */
  protected readonly isSheetFull: WritableSignal<boolean> = signal(false);

  /** "Edit bottle" over the form; the tabs have none. */
  protected readonly title: Signal<string> = computed(() => {
    const content: SheetContent = this.content();
    if (content.view === 'edit') return EDIT_TITLE[content.kind];
    return '';
  });

  protected readonly modeTabs: Tab<SheetMode>[] = [
    { id: 'bottle', label: 'Bottle' },
    { id: 'breast', label: 'Breast' },
    { id: 'diaper', label: 'Diaper' },
    { id: 'sleep', label: 'Sleep' },
    { id: 'note', label: 'Note' },
  ];

  /** The ion-modal, whose height is set to fit the tallest tab. */
  private readonly modal: Signal<ElementRef<HTMLElement>> = viewChild.required('modal', {
    read: ElementRef,
  });
  /** The tabs and ×, and the stacked tabs under them (only there while the sheet is open). */
  private readonly sheetHeader: Signal<ElementRef<HTMLElement> | undefined> = viewChild(
    'sheetHeader',
    { read: ElementRef },
  );
  private readonly sheetBody: Signal<ElementRef<HTMLElement> | undefined> = viewChild('sheetBody');

  constructor() {
    // Whenever the stacked tabs change size (opening, fonts loading, more babies), fit the sheet.
    toObservable(this.sheetBody)
      .pipe(
        switchMap((sheetBody: ElementRef<HTMLElement> | undefined) =>
          sheetBody ? watchSize(sheetBody.nativeElement) : EMPTY,
        ),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.setSheetHeightToTallestTab());
  }

  /** A Start on the Breast tab: the sheet goes on to the feeds going, with their stopwatches. */
  protected editRunningBreastfeeds(): void {
    this.content.set(getRunningBreastfeedsContent(this.breastfeedService));
  }

  /**
   * Makes the sheet as tall as the tabs and × plus the tallest tab, up to 94% of the screen (a
   * taller tab scrolls). Set as the modal's --height, Ionic's variable for a sheet's height.
   */
  private setSheetHeightToTallestTab(): void {
    // Already full height: the other tabs are hidden now, so they can't be measured.
    if (this.isSheetFull()) {
      return;
    }
    const headerHeight: number = this.sheetHeader()?.nativeElement.offsetHeight ?? 0;
    const tallestTabHeight: number = this.sheetBody()?.nativeElement.offsetHeight ?? 0;
    const maxHeight: number = window.innerHeight * MAX_SHEET_SCREEN_FRACTION;
    const sheetHeight: number = Math.min(headerHeight + tallestTabHeight, maxHeight);
    this.modal().nativeElement.style.setProperty('--height', `${Math.ceil(sheetHeight)}px`);
    if (headerHeight + tallestTabHeight > maxHeight) {
      this.isSheetFull.set(true);
    }
  }
}

/** Emits every time the element's size changes (and once when it starts being watched). */
function watchSize(element: HTMLElement): Observable<void> {
  return new Observable<void>((subscriber: Subscriber<void>) => {
    const resizeObserver: ResizeObserver = new ResizeObserver(() => subscriber.next());
    resizeObserver.observe(element);
    return () => resizeObserver.disconnect();
  });
}
