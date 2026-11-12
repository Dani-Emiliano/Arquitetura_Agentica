import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startAuthStub, type AuthStub } from "./helpers/auth-stub";

/**
 * Integração de US-01: as Server Actions reais (`src/app/(auth)/actions.ts`,
 * `src/app/tarefas/actions.ts`), o gateway real e o `@supabase/supabase-js` real,
 * conversando por HTTP com um substituto local do Supabase Auth (helpers/auth-stub.ts).
 * Do Next.js só são trocados os cookies da requisição (um pote em memória) e o
 * `redirect` (que aqui lança o destino). O Supabase Auth de verdade não existe neste
 * ambiente e não é exercitado.
 */

const mocks = vi.hoisted(() => {
  type Cookie = { name: string; value: string };
  const jar = new Map<string, string>();

  class RedirectSignal extends Error {
    constructor(readonly destination: string) {
      super(`redirect:${destination}`);
    }
  }

  const cookieStore = {
    getAll(): Cookie[] {
      return [...jar].map(([name, value]) => ({ name, value }));
    },
    set(name: string, value: string, options?: { maxAge?: number }) {
      if (value === "" || options?.maxAge === 0) jar.delete(name);
      else jar.set(name, value);
    },
  };

  return { jar, cookieStore, RedirectSignal };
});

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => mocks.cookieStore }));
vi.mock("next/navigation", () => ({
  redirect: (destination: string) => {
    throw new mocks.RedirectSignal(destination);
  },
}));

import { signInAction, signOutAction, signUpAction } from "@/app/(auth)/actions";
import {
  createTaskAction,
  deleteTaskAction,
  listTasksAction,
  setTaskStatusAction,
} from "@/app/tarefas/actions";
import { getCurrentUser } from "@/lib/supabase/session";

let stub: AuthStub;

/**
 * Cookies de sessão do Supabase guardados para a "requisição" atual
 * (`sb-<projeto>-auth-token`, inteiro ou em pedaços `.0`, `.1`...). O cookie
 * `...-code-verifier` do fluxo PKCE não é sessão e fica de fora.
 */
function sessionCookies(): string[] {
  return [...mocks.jar.keys()].filter((name) => /^sb-.*-auth-token(\.\d+)?$/.test(name));
}

/** Simula outro navegador: sem cookies. */
function newBrowser() {
  mocks.jar.clear();
}

/** Executa a ação e devolve para onde ela redirecionou (ou `null` se não redirecionou). */
async function redirectOf(action: () => Promise<unknown>): Promise<string | null> {
  try {
    await action();
    return null;
  } catch (error) {
    if (error instanceof mocks.RedirectSignal) return error.destination;
    throw error;
  }
}

beforeAll(async () => {
  stub = await startAuthStub();
  process.env.NEXT_PUBLIC_SUPABASE_URL = stub.url;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "chave-anon-de-teste";
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterAll(async () => {
  await stub.close();
});

beforeEach(() => {
  stub.reset();
  newBrowser();
});

describe("US-01 cadastro (Server Actions + supabase-js + Auth simulado)", () => {
  it("CA-01: e-mail válido e senha de 8 caracteres criam a conta e deixam a pessoa autenticada", async () => {
    const destination = await redirectOf(() =>
      signUpAction({ email: "ana@exemplo.com", password: "12345678" }),
    );

    expect(destination).toBe("/tarefas");
    expect(stub.accounts.map((account) => account.email)).toEqual(["ana@exemplo.com"]);
    expect(sessionCookies().length).toBeGreaterThan(0);
    const user = await getCurrentUser();
    expect(user).toEqual({ id: stub.accounts[0]?.id, email: "ana@exemplo.com" });
  });

  it("CA-02: senha de 7 caracteres é recusada como senha curta e nenhuma conta é criada", async () => {
    const result = await signUpAction({ email: "ana@exemplo.com", password: "1234567" });

    expect(result).toEqual({
      ok: false,
      fieldErrors: { password: "password_short" },
      formError: null,
    });
    expect(stub.accounts).toEqual([]);
    expect(stub.requests).not.toContain("POST /auth/v1/signup");
    expect(sessionCookies()).toEqual([]);
  });

  it("CA-03: e-mail 'ana@' é recusado como e-mail inválido e nenhuma conta é criada", async () => {
    const result = await signUpAction({ email: "ana@", password: "12345678" });

    expect(result).toEqual({
      ok: false,
      fieldErrors: { email: "email_invalid" },
      formError: null,
    });
    expect(stub.accounts).toEqual([]);
    expect(stub.requests).not.toContain("POST /auth/v1/signup");
  });

  it("CA-06: com conta 'Ana@Exemplo.com', cadastrar 'ana@exemplo.com' é recusado por e-mail em uso", async () => {
    await redirectOf(() =>
      signUpAction({ email: "Ana@Exemplo.com", password: "12345678" }),
    );
    expect(stub.accounts).toHaveLength(1);
    newBrowser();

    const result = await signUpAction({ email: "ana@exemplo.com", password: "outrasenha" });

    expect(result).toEqual({
      ok: false,
      fieldErrors: { email: "email_in_use" },
      formError: null,
    });
    expect(stub.accounts).toHaveLength(1);
    expect(sessionCookies()).toEqual([]);
  });

  it("CA-06: o inverso também vale (conta 'ana@exemplo.com', tentativa 'ANA@EXEMPLO.COM')", async () => {
    await redirectOf(() =>
      signUpAction({ email: "ana@exemplo.com", password: "12345678" }),
    );
    newBrowser();

    const result = await signUpAction({ email: " ANA@EXEMPLO.COM ", password: "12345678" });

    expect(result).toMatchObject({ ok: false, fieldErrors: { email: "email_in_use" } });
    expect(stub.accounts).toHaveLength(1);
  });

  it("RN-10: entrada malformada na ação (sem campos) é recusada no servidor", async () => {
    const result = await signUpAction(null as unknown as { email: string; password: string });

    expect(result).toEqual({
      ok: false,
      fieldErrors: { email: "email_invalid", password: "password_short" },
      formError: null,
    });
    expect(stub.accounts).toEqual([]);
  });
});

describe("US-01 entrada e saída (Server Actions + supabase-js + Auth simulado)", () => {
  async function registerAna() {
    await redirectOf(() =>
      signUpAction({ email: "ana@exemplo.com", password: "12345678" }),
    );
    newBrowser();
  }

  it("CA-04: senha errada é recusada com credenciais inválidas e nenhuma sessão é criada", async () => {
    await registerAna();
    const sessionsBefore = stub.activeSessions();

    const result = await signInAction({ email: "ana@exemplo.com", password: "senhaerrada" });

    expect(result).toEqual({ ok: false, fieldErrors: {}, formError: "credentials" });
    expect(sessionCookies()).toEqual([]);
    expect(stub.activeSessions()).toBe(sessionsBefore);
    expect(await getCurrentUser()).toBeNull();
  });

  it("CA-04: e-mail sem conta recebe a mesma resposta (PU-04)", async () => {
    await registerAna();

    const result = await signInAction({ email: "bia@exemplo.com", password: "12345678" });

    expect(result).toEqual({ ok: false, fieldErrors: {}, formError: "credentials" });
    expect(sessionCookies()).toEqual([]);
  });

  it("US-01: com a senha certa a pessoa entra, mesmo digitando o e-mail em maiúsculas", async () => {
    await registerAna();

    const destination = await redirectOf(() =>
      signInAction({ email: "ANA@Exemplo.com", password: "12345678" }),
    );

    expect(destination).toBe("/tarefas");
    expect((await getCurrentUser())?.email).toBe("ana@exemplo.com");
  });

  it("CA-05: ao sair, a sessão é encerrada e as ações de tarefas deixam de ser possíveis", async () => {
    await registerAna();
    await redirectOf(() =>
      signInAction({ email: "ana@exemplo.com", password: "12345678" }),
    );
    expect(await getCurrentUser()).not.toBeNull();
    const sessionsBefore = stub.activeSessions();

    const destination = await redirectOf(() => signOutAction());

    expect(destination).toBe("/entrar");
    expect(sessionCookies()).toEqual([]);
    expect(stub.activeSessions()).toBe(sessionsBefore - 1);
    expect(await getCurrentUser()).toBeNull();

    const taskId = "00000000-0000-4000-8000-000000000001";
    expect(await redirectOf(() => listTasksAction())).toBe("/entrar");
    expect(await redirectOf(() => createTaskAction("Nova"))).toBe("/entrar");
    expect(await redirectOf(() => setTaskStatusAction(taskId, "completed"))).toBe("/entrar");
    expect(await redirectOf(() => deleteTaskAction(taskId))).toBe("/entrar");
    expect(stub.requests.some((route) => route.includes("/rest/v1/"))).toBe(false);
  });

  it("CA-05: se o provedor falhar ao sair, a sessão deste navegador é encerrada mesmo assim", async () => {
    await registerAna();
    await redirectOf(() =>
      signInAction({ email: "ana@exemplo.com", password: "12345678" }),
    );
    stub.failLogout = true;

    const destination = await redirectOf(() => signOutAction());

    expect(destination).toBe("/entrar");
    expect(sessionCookies(), "cookie de sessão depois de Sair").toEqual([]);
    expect(await getCurrentUser()).toBeNull();
  });

  it("CA-15: sem sessão, nenhuma ação de tarefas chega ao banco", async () => {
    expect(await redirectOf(() => listTasksAction())).toBe("/entrar");
    expect(stub.requests.some((route) => route.includes("/rest/v1/"))).toBe(false);
  });
});

describe("US-03 falha na busca (Server Action + supabase-store real)", () => {
  it("CA-14: com sessão válida e o banco respondendo erro, a ação devolve falha sem lista", async () => {
    await redirectOf(() =>
      signUpAction({ email: "ana@exemplo.com", password: "12345678" }),
    );

    const result = await listTasksAction();

    expect(result).toEqual({ ok: false });
    expect(stub.requests).toContain("GET /rest/v1/tasks");
  });

  it("UX-T3: com o banco respondendo erro, criar devolve o erro genérico e concluir/excluir falham", async () => {
    await redirectOf(() =>
      signUpAction({ email: "ana@exemplo.com", password: "12345678" }),
    );
    const taskId = "00000000-0000-4000-8000-000000000001";

    expect(await createTaskAction("Comprar pão")).toEqual({ ok: false, error: "generic" });
    expect(await setTaskStatusAction(taskId, "completed")).toEqual({ ok: false });
    expect(await deleteTaskAction(taskId)).toEqual({ ok: false });
  });
});
