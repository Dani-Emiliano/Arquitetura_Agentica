export const PASSWORD_MIN_LENGTH = 8;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type CredentialsFieldErrors = {
  email?: "email_invalid" | "email_in_use";
  password?: "password_short";
};

export type CredentialsValidation =
  | { ok: true; email: string; password: string }
  | { ok: false; fieldErrors: CredentialsFieldErrors };

/** RN-08: e-mail único sem diferenciar maiúsculas; por isso é normalizado. */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return email.length <= 254 && EMAIL_PATTERN.test(email);
}

/** RN-08 e RN-10: validação de cadastro aplicada no servidor. */
export function validateSignUpCredentials(
  rawEmail: unknown,
  rawPassword: unknown,
): CredentialsValidation {
  const email = typeof rawEmail === "string" ? normalizeEmail(rawEmail) : "";
  const password = typeof rawPassword === "string" ? rawPassword : "";
  const fieldErrors: CredentialsFieldErrors = {};

  if (!isValidEmail(email)) fieldErrors.email = "email_invalid";
  if ([...password].length < PASSWORD_MIN_LENGTH) {
    fieldErrors.password = "password_short";
  }

  if (fieldErrors.email || fieldErrors.password) {
    return { ok: false, fieldErrors };
  }
  return { ok: true, email, password };
}
