import { WritableSignal } from '@angular/core';
import { isAuthError } from '@supabase/supabase-js';

/** What a feature service shows while saving: buttons disable on `isSaving`, and `error` says why a save failed. */
export interface SaveState {
  readonly isSaving: WritableSignal<boolean>;
  readonly error: WritableSignal<string | null>;
}

/**
 * Runs a write with isSaving/error handling, then reloads. Resolves false (with the message in
 * `error`) if it failed, so callers can keep the sheet open. Saves never throw.
 */
export async function runSave(
  saveState: SaveState,
  write: () => Promise<unknown>,
  reload: () => Promise<void>,
): Promise<boolean> {
  saveState.isSaving.set(true);
  saveState.error.set(null);
  let failure: unknown = null;
  try {
    await write();
  } catch (e) {
    failure = e;
  }
  await reload();
  saveState.isSaving.set(false);
  if (failure) {
    saveState.error.set(getErrorMessage(failure));
    return false;
  }
  return true;
}

/** What browsers say when a request can't reach the server (Chrome, Safari, Firefox). */
export const NETWORK_FAILURE_MESSAGE: string =
  "Can't reach Maezel. Check your connection and try again.";
const NETWORK_FAILURE_MESSAGE_PATTERN: RegExp = /Failed to fetch|Load failed|NetworkError/;

/** A wrong or expired emailed code (sign-up or password reset). */
const EXPIRED_CODE_MESSAGE: string =
  "That code didn't work. Check the newest email, or ask for a new code.";

/** The message to show for a thrown error (an Error, a Supabase error object, or anything else). */
export function getErrorMessage(e: unknown): string {
  if (isAuthError(e) && e.code === 'otp_expired') return EXPIRED_CODE_MESSAGE;
  const message: string = getRawErrorMessage(e);
  if (NETWORK_FAILURE_MESSAGE_PATTERN.test(message)) {
    return NETWORK_FAILURE_MESSAGE;
  }
  return message;
}

function getRawErrorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (e && typeof e === 'object' && 'message' in e)
    return String((e as { message: unknown }).message);
  return String(e);
}
