import { describe, expect, it } from "vitest";
import { normalizeEmail, validateSignUpCredentials } from "./auth";

describe("validateSignUpCredentials (RN-08)", () => {
  it("aceita e-mail válido e senha de 8 caracteres, normalizando o e-mail", () => {
    expect(validateSignUpCredentials("  Ana@Exemplo.com ", "12345678")).toEqual({
      ok: true,
      email: "ana@exemplo.com",
      password: "12345678",
    });
  });

  it("recusa senha de 7 caracteres (CA-02)", () => {
    expect(validateSignUpCredentials("ana@exemplo.com", "1234567")).toEqual({
      ok: false,
      fieldErrors: { password: "password_short" },
    });
  });

  it.each(["ana@", "ana", "@exemplo.com", "ana@exemplo", "a b@exemplo.com", ""])(
    "recusa e-mail com formato inválido: %j (CA-03)",
    (email) => {
      expect(validateSignUpCredentials(email, "12345678")).toEqual({
        ok: false,
        fieldErrors: { email: "email_invalid" },
      });
    },
  );

  it("devolve os dois erros quando e-mail e senha são inválidos", () => {
    expect(validateSignUpCredentials("ana@", "123")).toEqual({
      ok: false,
      fieldErrors: { email: "email_invalid", password: "password_short" },
    });
  });

  it("recusa valores que não são texto", () => {
    expect(validateSignUpCredentials(undefined, 12345678)).toEqual({
      ok: false,
      fieldErrors: { email: "email_invalid", password: "password_short" },
    });
  });

  it("não remove espaços da senha", () => {
    const result = validateSignUpCredentials("ana@exemplo.com", " 1234567");
    expect(result).toMatchObject({ ok: true, password: " 1234567" });
  });
});

describe("normalizeEmail", () => {
  it("iguala maiúsculas e minúsculas (CA-06)", () => {
    expect(normalizeEmail("Ana@Exemplo.com")).toBe(normalizeEmail("ana@exemplo.com"));
  });
});
