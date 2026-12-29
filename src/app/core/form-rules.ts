import {
  email,
  FieldContext,
  maxLength,
  minLength,
  pattern,
  required,
  SchemaPath,
  validate,
} from '@angular/forms/signals';

/** Must match `minimum_password_length` in supabase/config.toml and the dashboard's password policy. */
export const MINIMUM_PASSWORD_LENGTH: number = 8;

export const NEW_PASSWORD_HINT: string = `At least ${MINIMUM_PASSWORD_LENGTH} characters`;

export const NAME_MAX_LENGTH: number = 30;

/** A person's or a baby's name. */
export function applyNameRules(name: SchemaPath<string>, requiredMessage: string): void {
  required(name, { message: requiredMessage });
  // An empty field is already reported by `required` above.
  validate(name, ({ value }: FieldContext<string>) => {
    if (value() !== '' && value().trim() === '') {
      return { kind: 'required', message: requiredMessage };
    }
    return null;
  });
  maxLength(name, NAME_MAX_LENGTH, { message: `Use at most ${NAME_MAX_LENGTH} characters` });
}

/** "Your name" on the welcome forms. */
export function applyDisplayNameRules(displayName: SchemaPath<string>): void {
  applyNameRules(displayName, 'Enter your name');
}

export function applyEmailRules(emailAddress: SchemaPath<string>): void {
  required(emailAddress, { message: 'Enter your email address' });
  email(emailAddress, { message: 'Enter a valid email address' });
}

export function applyNewPasswordRules(
  password: SchemaPath<string>,
  confirmPassword: SchemaPath<string>,
): void {
  required(password, { message: 'Choose a password' });
  minLength(password, MINIMUM_PASSWORD_LENGTH, { message: NEW_PASSWORD_HINT });
  required(confirmPassword, { message: 'Type the password again' });
  // An empty field is already reported by `required` above.
  validate(confirmPassword, ({ value, valueOf }: FieldContext<string>) => {
    if (value() !== '' && value() !== valueOf(password)) {
      return { kind: 'passwordsDoNotMatch', message: "The passwords don't match" };
    }
    return null;
  });
}

/** A 6-digit code from a Supabase email (`otp_length` in supabase/config.toml). */
export function applyEmailedCodeRules(code: SchemaPath<string>): void {
  required(code, { message: 'Enter the 6-digit code from the email' });
  pattern(code, /^\d{6}$/, { message: 'Enter the 6-digit code from the email' });
}

/** The add sheet's forms with a card per baby: at least one baby is switched on. */
export function applyIncludedBabyRules<Entry extends { isIncluded: boolean }>(
  children: SchemaPath<Entry[]>,
): void {
  validate(children, ({ value }: FieldContext<Entry[]>) => {
    const isAnyBabyIncluded: boolean = value().some((entry: Entry) => entry.isIncluded);
    if (!isAnyBabyIncluded) {
      return { kind: 'noChildIncluded', message: 'Include at least one baby' };
    }
    return null;
  });
}
