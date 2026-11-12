import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { resolveRouteRedirect } from "@/lib/auth/routes";
import { readSupabaseEnv } from "@/lib/supabase/env";

/**
 * Renova a sessão do Supabase (cookies) e aplica os redirecionamentos de rota
 * de docs/02-ux.md, seção 1. As páginas repetem a checagem; a garantia real é a RLS.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const env = readSupabaseEnv();
  let hasSession = false;

  if (env) {
    const supabase = createServerClient(env.url, env.anonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    });

    try {
      const { data } = await supabase.auth.getUser();
      hasSession = data.user !== null;
    } catch {
      hasSession = false;
    }
  }

  const destination = resolveRouteRedirect(request.nextUrl.pathname, hasSession);
  if (!destination) return response;

  const url = request.nextUrl.clone();
  url.pathname = destination;
  url.search = "";
  const redirectResponse = NextResponse.redirect(url);
  for (const cookie of response.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }
  return redirectResponse;
}

export const config = {
  matcher: ["/", "/entrar", "/cadastro", "/tarefas/:path*"],
};
