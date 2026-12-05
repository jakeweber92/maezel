export type ResetPasswordStep = 'sendCode' | 'enterCode' | 'chooseNewPassword';

export interface SendResetCodeFormModel {
  email: string;
}

export interface EnterResetCodeFormModel {
  code: string;
}

export interface NewPasswordFormModel {
  newPassword: string;
  confirmPassword: string;
}
