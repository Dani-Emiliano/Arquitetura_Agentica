import {
  isValidEmail,
  normalizeEmail,
  validateSignUpCredentials,
  type CredentialsFieldErrors,
} from "@/lib/validation/auth";

export type AuthGatewayError = { code?: string; message: string };

/** O que a regra de autenticação precisa do provedor (Supabase Auth). */
export type AuthGateway = {
  signUp(
    email: string,
    password: string,
  ): Promise<{
    error: AuthGatewayError | null;
    /** A sessão foi iniciada (CA-01). */
    hasSession: boolean;
    /** O provedor sinalizou, sem erro, que o e-mail já tem conta. */
    alreadyRegistered: boolean;
  }>;
  signIn(
    email: string,
    password: string,
  ): Promise<{ error: AuthGatewayError | null }>;
};

export type AuthResult =
  | { ok: true }
  | {
      ok: false;
      fieldErrors: CredentialsFieldErrors;
      formError: "credentials" | "generic" | null;
    };

const EMAIL_IN_USE_CODES = new Set(["user_already_exists", "email_exists"]);

function mapSignUpError(error: AuthGatewayError): AuthResult {
  if (
    (error.code && EMAIL_IN_USE_CODES.has(error.code)) ||
    /already registered/i.test(error.message)
  ) {
    return {
      ok: false,
      fieldErrors: { email: "email_in_use" },
      formError: null,
    };
  }
  if (error.code === "weak_password") {
    return {
      ok: false,
      fieldErrors: { password: "password_short" },
      formError: null,
    };
  }
  if (error.code === "email_address_invalid") {
    return {
      ok: false,
      fieldErrors: { email: "email_invalid" },
      formError: null,
    };
  }
  return { ok: false, fieldErrors: {}, formError: "generic" };
}

/** US-01: cadastro (CA-01, CA-02, CA-03, CA-06). Valida antes de chamar o provedor. */
export async function signUp(
  gateway: AuthGateway,
  rawEmail: unknown,
  rawPassword: unknown,
): Promise<AuthResult> {
  const validation = validateSignUpCredentials(rawEmail, rawPassword);
  if (!validation.ok) {
    return { ok: false, fieldErrors: validation.fieldErrors, formError: null };
  }

  try {
    const result = await gateway.signUp(validation.email, validation.password);
    if (result.error) return mapSignUpError(result.error);
    if (result.alreadyRegistered) {
      return {
        ok: false,
        fieldErrors: { email: "email_in_use" },
        formError: null,
      };
    }
    // Sem sessão a conta não ficou autenticada (ex.: confirmação de e-mail ligada).
    if (!result.hasSession) {
      return { ok: false, fieldErrors: {}, formError: "generic" };
    }
    return { ok: true };
  } catch {
    return { ok: false, fieldErrors: {}, formError: "generic" };
  }
}

/** US-01: entrada (CA-04). A mesma mensagem vale para e-mail inexistente e senha errada. */
export async function signIn(
  gateway: AuthGateway,
  rawEmail: unknown,
  rawPassword: unknown,
): Promise<AuthResult> {
  const email = typeof rawEmail === "string" ? normalizeEmail(rawEmail) : "";
  const password = typeof rawPassword === "string" ? rawPassword : "";
  const invalidCredentials: AuthResult = {
    ok: false,
    fieldErrors: {},
    formError: "credentials",
  };

  if (!isValidEmail(email) || password.length === 0) return invalidCredentials;

  try {
    const { error } = await gateway.signIn(email, password);
    if (!error) return { ok: true };
    if (
      error.code === "invalid_credentials" ||
      /invalid login credentials/i.test(error.message)
    ) {
      return invalidCredentials;
    }
    return { ok: false, fieldErrors: {}, formError: "generic" };
  } catch {
    return { ok: false, fieldErrors: {}, formError: "generic" };
  }
}
