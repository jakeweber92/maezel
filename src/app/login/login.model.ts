/** What the sign-in form edits. */
export interface LoginFormModel {
  email: string;
  password: string;
}

/**
 * Why the last sign-in failed. An unconfirmed account gets its own kind, so the page can link to
 * the code screen.
 */
export interface SignInError {
  kind: 'signInFailed' | 'emailNotConfirmed';
  message: string;
}
