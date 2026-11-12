import "server-only";
import type { AppSupabaseClient } from "@/lib/supabase/server";
import type { AuthGateway } from "./service";

/** Liga a regra de autenticação ao Supabase Auth. */
export function createSupabaseAuthGateway(
  supabase: AppSupabaseClient,
): AuthGateway {
  return {
    async signUp(email, password) {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) {
        return {
          error: { code: error.code, message: error.message },
          hasSession: false,
          alreadyRegistered: false,
        };
      }
      // Com confirmação de e-mail ligada, o Auth devolve um usuário sem identidades
      // quando o e-mail já tem conta, em vez de erro.
      const alreadyRegistered =
        data.session === null && data.user?.identities?.length === 0;
      return {
        error: null,
        hasSession: data.session !== null,
        alreadyRegistered,
      };
    },
    async signIn(email, password) {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      return {
        error: error ? { code: error.code, message: error.message } : null,
      };
    },
  };
}
