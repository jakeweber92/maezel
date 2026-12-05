import { Injectable, Signal, signal, WritableSignal } from '@angular/core';

/** The current time, ticking once a second. App-wide: any screen that shows elapsed time reads it. */
@Injectable({ providedIn: 'root' })
export class ClockService {
  private readonly currentTimeMs: WritableSignal<number> = signal(Date.now());
  /** Current time in ms, updated every second; drives "ago" labels, stopwatches and the date heading. */
  readonly nowMs: Signal<number> = this.currentTimeMs.asReadonly();

  constructor() {
    setInterval(() => this.currentTimeMs.set(Date.now()), 1000);
  }
}
