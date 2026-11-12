import { describe, expect, it } from "vitest";
import { resolveRouteRedirect } from "./routes";

describe("resolveRouteRedirect (docs/02-ux.md, seção 1)", () => {
  it("sem sessão: / e /tarefas vão para /entrar; telas de acesso ficam", () => {
    expect(resolveRouteRedirect("/", false)).toBe("/entrar");
    expect(resolveRouteRedirect("/tarefas", false)).toBe("/entrar");
    expect(resolveRouteRedirect("/tarefas/x", false)).toBe("/entrar");
    expect(resolveRouteRedirect("/entrar", false)).toBeNull();
    expect(resolveRouteRedirect("/cadastro", false)).toBeNull();
  });

  it("com sessão: / e telas de acesso vão para /tarefas; /tarefas fica", () => {
    expect(resolveRouteRedirect("/", true)).toBe("/tarefas");
    expect(resolveRouteRedirect("/entrar", true)).toBe("/tarefas");
    expect(resolveRouteRedirect("/cadastro", true)).toBe("/tarefas");
    expect(resolveRouteRedirect("/tarefas", true)).toBeNull();
  });

  it("não interfere em outras rotas", () => {
    expect(resolveRouteRedirect("/tarefas-antigas", false)).toBeNull();
    expect(resolveRouteRedirect("/outra", true)).toBeNull();
  });
});
