import { PostgrestSingleResponse } from '@supabase/supabase-js';

/** NoInfer: the type comes from the query, so an annotation on the result is checked, not trusted. */
export function getDataOrThrow<T>(result: PostgrestSingleResponse<T>): NoInfer<T> {
  if (result.error) throw result.error;
  return result.data;
}

/**
 * For a signal's `equal` option: whether a reload brought back the same data. Reloads (live sync,
 * coming back to the app) usually change nothing; then the signal keeps its value and the screen
 * isn't redrawn.
 */
export function isSameData<T>(current: T, reloaded: T): boolean {
  return JSON.stringify(current) === JSON.stringify(reloaded);
}
