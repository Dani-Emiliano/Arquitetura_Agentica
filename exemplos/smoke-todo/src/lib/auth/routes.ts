export const ROUTES = {
  home: "/",
  signIn: "/entrar",
  signUp: "/cadastro",
  tasks: "/tarefas",
} as const;

/**
 * Regras de rota de docs/02-ux.md, seção 1. Devolve o destino do redirecionamento
 * ou `null` quando a rota pode ser exibida. É conveniência: a garantia real é a RLS.
 */
export function resolveRouteRedirect(
  pathname: string,
  hasSession: boolean,
): string | null {
  const isTasks =
    pathname === ROUTES.tasks || pathname.startsWith(`${ROUTES.tasks}/`);

  if (pathname === ROUTES.home) {
    return hasSession ? ROUTES.tasks : ROUTES.signIn;
  }
  if (isTasks) {
    return hasSession ? null : ROUTES.signIn;
  }
  if (pathname === ROUTES.signIn || pathname === ROUTES.signUp) {
    return hasSession ? ROUTES.tasks : null;
  }
  return null;
}
