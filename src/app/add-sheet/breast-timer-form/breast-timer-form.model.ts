import { UnsavedBreastfeed } from '../../core/models';

export interface BreastTimerFormModel {
  /** The start every baby who hasn't started follows until theirs is picked, or null. */
  sharedStartedAt: string | null;
  children: UnsavedBreastfeed[];
}
