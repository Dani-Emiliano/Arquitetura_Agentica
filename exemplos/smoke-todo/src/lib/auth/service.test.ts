import { describe, expect, it, vi } from "vitest";
import { signIn, signUp, type AuthGateway } from "./service";

function gateway(overrides: Partial<AuthGateway> = {}): AuthGateway {
  return {
    signUp: vi.fn(async () => ({
      error: null,
      hasSession: true,
      alreadyRegistered: false,
    })),
    signIn: vi.fn(async () => ({ error: null })),
    ...overrides,
  };
}

describe("signUp", () => {
  it("cria a conta com e-mail normalizado e sessão iniciada (CA-01)", async () => {
    const auth = gateway();
    await expect(signUp(auth, "Ana@Exemplo.com", "12345678")).resolves.toEqual({
      ok: true,
    });
    expect(auth.signUp).toHaveBeenCalledWith("ana@exemplo.com", "12345678");
  });

  it("recusa senha curta sem chamar o provedor (CA-02)", async () => {
    const auth = gateway();
    await expect(signUp(auth, "ana@exemplo.com", "1234567")).resolves.toEqual({
      ok: false,
      fieldErrors: { password: "password_short" },
      formError: null,
    });
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("recusa e-mail inválido sem chamar o provedor (CA-03)", async () => {
    const auth = gateway();
    await expect(signUp(auth, "ana@", "12345678")).resolves.toEqual({
      ok: false,
      fieldErrors: { email: "email_invalid" },
      formError: null,
    });
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it.each(["user_already_exists", "email_exists"])(
    "mapeia o erro %s do provedor para e-mail em uso (CA-06)",
    async (code) => {
      const auth = gateway({
        signUp: async () => ({
          error: { code, message: "User already registered" },
          hasSession: false,
          alreadyRegistered: false,
        }),
      });
      await expect(signUp(auth, "ana@exemplo.com", "12345678")).resolves.toEqual({
        ok: false,
        fieldErrors: { email: "email_in_use" },
        formError: null,
      });
    },
  );

  it("trata conta já existente sinalizada sem erro como e-mail em uso (CA-06)", async () => {
    const auth = gateway({
      signUp: async () => ({
        error: null,
        hasSession: false,
        alreadyRegistered: true,
      }),
    });
    await expect(signUp(auth, "ana@exemplo.com", "12345678")).resolves.toMatchObject({
      ok: false,
      fieldErrors: { email: "email_in_use" },
    });
  });

  it("mapeia senha fraca e e-mail recusado pelo provedor", async () => {
    const weak = gateway({
      signUp: async () => ({
        error: { code: "weak_password", message: "weak" },
        hasSession: false,
        alreadyRegistered: false,
      }),
    });
    await expect(signUp(weak, "ana@exemplo.com", "12345678")).resolves.toMatchObject({
      fieldErrors: { password: "password_short" },
    });

    const invalid = gateway({
      signUp: async () => ({
        error: { code: "email_address_invalid", message: "invalid" },
        hasSession: false,
        alreadyRegistered: false,
      }),
    });
    await expect(signUp(invalid, "ana@exemplo.com", "12345678")).resolves.toMatchObject({
      fieldErrors: { email: "email_invalid" },
    });
  });

  it("devolve erro genérico quando não há sessão, em erro desconhecido ou falha de rede", async () => {
    const generic = { ok: false, fieldErrors: {}, formError: "generic" };
    const noSession = gateway({
      signUp: async () => ({
        error: null,
        hasSession: false,
        alreadyRegistered: false,
      }),
    });
    const unknown = gateway({
      signUp: async () => ({
        error: { code: "unexpected_failure", message: "boom" },
        hasSession: false,
        alreadyRegistered: false,
      }),
    });
    const network = gateway({
      signUp: async () => {
        throw new Error("fetch failed");
      },
    });
    await expect(signUp(noSession, "ana@exemplo.com", "12345678")).resolves.toEqual(generic);
    await expect(signUp(unknown, "ana@exemplo.com", "12345678")).resolves.toEqual(generic);
    await expect(signUp(network, "ana@exemplo.com", "12345678")).resolves.toEqual(generic);
  });
});

describe("signIn", () => {
  const credentials = { ok: false, fieldErrors: {}, formError: "credentials" };

  it("entra com credenciais corretas, normalizando o e-mail", async () => {
    const auth = gateway();
    await expect(signIn(auth, " Ana@Exemplo.com", "12345678")).resolves.toEqual({
      ok: true,
    });
    expect(auth.signIn).toHaveBeenCalledWith("ana@exemplo.com", "12345678");
  });

  it("recusa senha errada com mensagem de credenciais inválidas (CA-04)", async () => {
    const auth = gateway({
      signIn: async () => ({
        error: { code: "invalid_credentials", message: "Invalid login credentials" },
      }),
    });
    await expect(signIn(auth, "ana@exemplo.com", "errada123")).resolves.toEqual(credentials);
  });

  it("recusa campos vazios ou e-mail malformado sem chamar o provedor", async () => {
    const auth = gateway();
    await expect(signIn(auth, "", "")).resolves.toEqual(credentials);
    await expect(signIn(auth, "ana@", "12345678")).resolves.toEqual(credentials);
    expect(auth.signIn).not.toHaveBeenCalled();
  });

  it("devolve erro genérico em falha do provedor ou de rede", async () => {
    const generic = { ok: false, fieldErrors: {}, formError: "generic" };
    const failing = gateway({
      signIn: async () => ({ error: { message: "Service unavailable" } }),
    });
    const network = gateway({
      signIn: async () => {
        throw new Error("fetch failed");
      },
    });
    await expect(signIn(failing, "ana@exemplo.com", "12345678")).resolves.toEqual(generic);
    await expect(signIn(network, "ana@exemplo.com", "12345678")).resolves.toEqual(generic);
  });
});
