export interface VerifyEmailFormModel {
  email: string;
  code: string;
}

export interface ResendCodeResult {
  kind: 'sent' | 'failed';
  message: string;
}
