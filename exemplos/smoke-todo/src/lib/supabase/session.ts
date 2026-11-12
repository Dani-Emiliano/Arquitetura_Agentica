import "server-only";
import { createSupabaseServerClient } from "./server";

export type SessionUser = { id: string; email: string };

/**
 * Usuário autenticado da requisição, validado no servidor de Auth.
 * Devolve `null` sem sessão ou se a verificação falhar (o acesso é negado).
 */
export async function getCurrentUser(): Promise<SessionUser | null> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    return { id: data.user.id, email: data.user.email ?? "" };
  } catch (error) {
    console.error("Falha ao verificar a sessão:", error);
    return null;
  }
}
