import { Injectable } from '@angular/core';

/**
 * How tall Ionic assumes the on-screen keyboard is (passed to provideIonicAngular in app.config).
 * In a browser Ionic can't measure the keyboard and would assume 290px, shorter than real phone
 * keyboards with their suggestion bar (~340-400px), which left the note just under the keyboard.
 * 520px clears them, with Save still showing under the note.
 */
export const KEYBOARD_HEIGHT_PX: number = 520;

/**
 * Typing a note with the on-screen keyboard. Everything for it is here, plus the "Add sheet and the
 * keyboard" block in src/styles.css:
 *
 * 1. The add sheet has one height (its tallest tab), with the note and Save always at the bottom
 *    (AddSheet and styles.css).
 * 2. When the note gets focus, Ionic adds KEYBOARD_HEIGHT_PX of room under the sheet's content
 *    (ion-content's --keyboard-offset) and scrolls the note up into view, so the sheet slides up
 *    as one piece.
 * 3. When the keyboard closes without the note losing focus (Android's back button), Ionic would
 *    keep that room and the screen would stay scrolled up. `start()` takes the focus off the field
 *    when Ionic reports the keyboard hid (ionKeyboardDidHide), so the screen scrolls back down.
 */
@Injectable({ providedIn: 'root' })
export class KeyboardService {
  /** Called once, from App. */
  start(): void {
    window.addEventListener('ionKeyboardDidHide', () => blurFocusedField());
  }
}

/** Takes the focus (and so the keyboard and Ionic's keyboard room) off whatever field has it. */
function blurFocusedField(): void {
  const focused: Element | null = document.activeElement;
  if (focused instanceof HTMLElement) focused.blur();
}
