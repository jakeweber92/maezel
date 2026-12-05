import { Injectable, signal, WritableSignal } from '@angular/core';

const STORAGE_KEY: string = 'maezel.lastSeen';

/**
 * "Since you last checked": when this device last had the app open (per device, in localStorage).
 * The stored time is refreshed when the app is opened/resumed and when it is closed/backgrounded;
 * `previousVisitAt` is the value from before this visit, which is what the home screen compares against
 * (null on this device's first visit).
 */
@Injectable({ providedIn: 'root' })
export class LastSeenService {
  readonly previousVisitAt: WritableSignal<Date | null> = signal<Date | null>(
    this.getPreviousVisitAndSaveNow(),
  );

  constructor() {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.saveVisitedNow();
      else this.previousVisitAt.set(this.getPreviousVisitAndSaveNow());
    });
    window.addEventListener('pagehide', () => this.saveVisitedNow());
  }

  /** Returns the stored visit time (null on a first visit), then stores now. */
  private getPreviousVisitAndSaveNow(): Date | null {
    let previous: Date | null = null;
    try {
      const stored: string | null = localStorage.getItem(STORAGE_KEY);
      if (stored) previous = new Date(Number(stored));
    } catch {
      /* storage unavailable: fall through */
    }
    this.saveVisitedNow();
    return previous && !Number.isNaN(previous.getTime()) ? previous : null;
  }

  private saveVisitedNow(): void {
    try {
      localStorage.setItem(STORAGE_KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
  }
}
